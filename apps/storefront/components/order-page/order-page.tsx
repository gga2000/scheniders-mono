"use client";

import { useState } from "react";
import { governorateLabel, resolveI18n, type I18nString, type LocaleCode, type ResolvedNarrative } from "@scheniders/shared";
import { shopperAddressLine } from "@scheniders/shared/order-page";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { RoadNotice } from "@scheniders/sections/helpers/road-notice";
import { readingRowClass, readingTextClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { ReceiptRow, SOFT_RECEIPT, SoftWhatsappLink } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import type { NotHomeDetails } from "@scheniders/shared/order-page-schemas";
import type { OrderPageAction } from "@/lib/order-page-actions";
import type { OrderPageData, OrderPageError, OrderPageOrder } from "@/lib/order-page-view";
import { CancelForm, NotHomeForm, ProblemForm } from "./ask-forms";
import { AddressForm, PhoneForm } from "./contact-forms";
import { DoorCard } from "./door-card";
import { Journey, stillComing } from "./journey";
import { Actions, SubmitRow, type Say } from "./parts";
import { AddForm, ExchangeForm, SwapForm } from "./piece-forms";
import { LineImage } from "./product-picker";
import { Sheet } from "./sheet";
import { REQUEST_LABEL, S } from "./strings";
import { useOrderPage } from "./use-order-page";

type Panel = "address" | "phone" | "swap" | "add" | "cancel" | "door" | "exchange" | "problem" | NotHomeDetails["choice"];

const PANEL_TITLE: Record<Panel, I18nString> = {
  address: S.changeAddress,
  phone: S.changePhone,
  swap: S.swap,
  add: S.add,
  cancel: S.cancel,
  door: S.door,
  exchange: S.exchange,
  problem: S.problem,
  other_day: S.otherDay,
  other_person: S.otherPerson,
  driver_note: S.driverNote,
};
/** Changes the order itself; the rest go to the shop as a message. */
const SAVES: ReadonlySet<OrderPageAction["action"]> = new Set(["confirm", "address", "phone", "swap", "add"]);

const CARD = "overflow-hidden rounded-bk-card border-bk border-bk-divider bg-bk-surface text-bk-ink";

function Detail({ icon, label, value, locale, ltr = false }: { icon: string; label: string; value: string; locale: LocaleCode; ltr?: boolean }) {
  return (
    <div className={cn("flex items-center gap-3 py-3", readingRowClass(locale))}>
      <MaterialIcon name={icon} className="shrink-0 text-xl text-bk-ink-soft" />
      <div className={cn("min-w-0 flex-1", readingTextClass(locale))}>
        <p className="font-bk-body text-[13px] text-bk-ink-soft">{label}</p>
        <p className={cn("text-pretty font-bk-body text-base font-bold", ltr && "tabular-nums")}>{ltr ? <bdi dir="ltr">{value}</bdi> : value}</p>
      </div>
    </div>
  );
}

/** What the shopper told the shop, and what came back: waiting, agreed, or not. */
function RequestRow({ request: r, locale, t }: { request: OrderPageOrder["requests"][number]; locale: LocaleCode; t: Say }) {
  const side = readingTextClass(locale);
  return (
    <li className={cn("flex items-start gap-3 p-4", readingRowClass(locale))}>
      <span
        aria-hidden="true"
        className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-bk-pill", r.status === "done" ? "bg-bk-success/15 text-bk-success" : "bg-bk-ink/[0.06]")}
      >
        <MaterialIcon name={r.status === "open" ? "schedule" : r.status === "done" ? "check_circle" : "info"} className="text-[22px]" />
      </span>
      <span className={cn("min-w-0 flex-1 font-bk-body", side)}>
        <span className="block text-[15px] font-bold">{t(REQUEST_LABEL[r.kind])}</span>
        <span className="block text-[13px] text-bk-ink-soft">{t(r.kind === "problem" && r.status !== "open" ? S.answered : S[r.status])}</span>
        {r.reply ? <span className="mt-2 block rounded-bk-input bg-bk-surface-alt px-3 py-2 text-sm">{r.reply}</span> : null}
      </span>
    </li>
  );
}

export function OrderPage({
  tenantId,
  locale,
  initial,
  narratives,
  whatsapp,
  road,
}: {
  tenantId: string;
  locale: LocaleCode;
  initial: OrderPageData;
  /** The shop's own words for where each order is, by order id at load. */
  narratives: Record<OrderPageOrder["stage"], Pick<ResolvedNarrative, "title" | "body">>;
  whatsapp: string | null;
  /** The road notices in force, when there are any. */
  road: PromiseSettings;
}) {
  const [orderId, setOrderId] = useState(initial.orders[0]?.id ?? "");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, run } = useOrderPage(tenantId, initial, panel !== null || busy);
  const [error, setError] = useState<OrderPageError | null>(null);
  const [notice, setNotice] = useState<I18nString | null>(null);
  const order = data.orders.find((o) => o.id === orderId) ?? data.orders[0];
  if (!order) return null;

  const t: Say = (text) => resolveI18n(text, locale);
  const rtl = readsRtl(locale);
  const side = readingTextClass(locale);
  const open = (next: Panel | null) => {
    setPanel(next);
    setError(null);
    setNotice(null);
  };
  const submit = async (action: OrderPageAction) => {
    setBusy(true);
    setError(null);
    const failed = await run(order.id, action);
    setBusy(false);
    if (failed) return setError(failed);
    setPanel(null);
    const asked = action.action === "cancel" ? order.can.cancel === "ask" : !SAVES.has(action.action);
    setNotice(asked ? S.sent : action.action === "confirm" || action.action === "cancel" ? null : S.saved);
    // The answer is said at the top, and the button was often far below it.
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const form = { order, locale, t, busy, error, submit };
  const { can, money } = order;
  // A gift is paid by its sender's transfer or by the one receiving it.
  const pays = money !== null && money.collect > 0 && !order.is_gift;
  const confirmed = order.self_confirmed_at !== null && can.edit;
  const hero = can.confirm
    ? { title: t(S.oneStep), body: t(S.oneStepBody) }
    : confirmed
      ? { title: t(S.confirmed), body: t(S.confirmedBody) }
      : narratives[order.stage];
  const address = order.address
    ? shopperAddressLine(order.address.governorate ? governorateLabel(order.address.governorate, locale) : "", order.address.city, order.address.details)
    : null;

  return (
    <>
      <div className="mx-auto max-w-md space-y-4 px-4 pb-bk-section pt-5" data-order-page={order.level}>
        <h1 className="sr-only">{t(S.heading)}</h1>
        {data.orders.length > 1 ? (
          <div role="group" aria-label={t(S.yourOrders)} className={cn("flex gap-2 overflow-x-auto", readingRowClass(locale))}>
            {data.orders.map((o) => (
              <button
                key={o.id}
                type="button"
                aria-pressed={o.id === order.id}
                onClick={() => {
                  setOrderId(o.id);
                  open(null);
                }}
                className={cn(
                  "min-h-11 shrink-0 rounded-bk-pill border-bk px-4 font-bk-body text-sm font-bold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
                  o.id === order.id ? "border-bk-ink bg-bk-ink text-bk-surface" : "border-bk-divider",
                )}
              >
                <bdi>{o.number}</bdi>
              </button>
            ))}
          </div>
        ) : null}

        <section className="rounded-bk-card bg-bk-surface-alt p-5 text-bk-ink">
          <p className={cn("font-bk-body text-[13px] text-bk-ink-soft", side)}>
            {t(S.orderNumber)} <bdi className="font-bold tabular-nums">{order.number}</bdi>
          </p>
          <p role="status" className={cn("mt-1 text-balance font-bk-display text-[26px] font-black leading-tight", side)}>
            {hero.title}
          </p>
          <p className={cn("mt-1 text-pretty font-bk-body text-[15px] text-bk-ink-soft", side)}>{hero.body}</p>
          <Journey key={order.id} stage={order.stage} locale={locale} t={t} />
          {can.confirm && address ? (
            <div className="mt-4">
              <div className="divide-y divide-bk-divider rounded-bk-card bg-bk-surface px-4">
                <Detail icon="call" label={t(S.yourPhone)} value={order.phone} locale={locale} ltr />
                <Detail icon="location_on" label={t(S.yourAddress)} value={address} locale={locale} />
                <div className={cn("flex items-baseline justify-between gap-3 py-3", readingRowClass(locale))}>
                  <span className="font-bk-body text-[13px] text-bk-ink-soft">{t(pays ? S.payAtDoor : order.paid ? S.totalPaid : S.total)}</span>
                  <span className="font-bk-display text-xl font-black tabular-nums">
                    <bdi>{formatPrice(money ? (pays ? money.collect : money.total) : 0, locale)}</bdi>
                  </span>
                </div>
              </div>
              <SubmitRow label={t(S.confirm)} busy={busy && panel === null} error={panel === null ? error : null} locale={locale} onClick={() => void submit({ action: "confirm" })} />
              <p className="mt-2 text-center font-bk-body text-[13px] text-bk-ink-soft">{t(S.mayCall)}</p>
            </div>
          ) : null}
        </section>

        {stillComing(order.stage) ? (
          <RoadNotice settings={road} governorate={order.address?.governorate} locale={locale} ordered className="rounded-bk-card" />
        ) : null}

        {notice ? (
          <p role="status" className={cn("flex items-center justify-center gap-2 rounded-bk-input bg-bk-success/15 px-4 py-3 font-bk-body text-sm font-bold", readingRowClass(locale))}>
            <MaterialIcon name="check_circle" className="text-xl" />
            {t(notice)}
          </p>
        ) : null}

        {order.requests.length > 0 ? (
          <section>
            <h2 className={cn("mb-2 font-bk-display text-lg font-black", side)}>{t(S.requests)}</h2>
            <ul className={cn(CARD, "divide-y divide-bk-divider")}>
              {order.requests.map((r) => (
                <RequestRow key={r.created_at + r.kind} request={r} locale={locale} t={t} />
              ))}
            </ul>
          </section>
        ) : null}

        {money && !order.is_gift && (order.stage === "shipped" || order.stage === "confirmed") ? (
          <button
            type="button"
            onClick={() => open("door")}
            className={cn("flex w-full items-center gap-4 rounded-bk-card bg-bk-ink p-4 text-bk-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus focus-visible:ring-offset-2", readingRowClass(locale))}
          >
            <MaterialIcon name="payments" className="shrink-0 text-3xl" />
            <span className={cn("min-w-0 flex-1", side)}>
              <span className="block font-bk-display text-lg font-black">{t(S.door)}</span>
              <span className="block font-bk-body text-[13px] opacity-80">{t(S.doorNote)}</span>
            </span>
            <span className="shrink-0 font-bk-display text-lg font-black tabular-nums">
              <bdi>{formatPrice(money.pay || money.collect, locale)}</bdi>
            </span>
          </button>
        ) : null}

        {can.not_home ? (
          <section>
            <h2 className={cn("mb-2 font-bk-display text-lg font-black", side)}>{t(S.notHome)}</h2>
            <Actions
              locale={locale}
              actions={[
                { icon: "calendar_month", label: t(S.otherDay), onClick: () => open("other_day") },
                { icon: "person", label: t(S.otherPerson), onClick: () => open("other_person") },
                { icon: "edit_note", label: t(S.driverNote), onClick: () => open("driver_note") },
              ]}
            />
          </section>
        ) : null}

        {can.edit ? (
          <section>
            <h2 className={cn("font-bk-display text-lg font-black", side)}>{t(S.change)}</h2>
            <p className={cn("mb-2.5 font-bk-body text-[13px] text-bk-ink-soft", side)}>{t(S.editUntil)}</p>
            <Actions
              locale={locale}
              actions={[
                { icon: "location_on", label: t(S.changeAddress), onClick: () => open("address") },
                ...(can.phone ? [{ icon: "call", label: t(S.changePhone), onClick: () => open("phone") }] : []),
                ...(can.pieces && order.lines.some((l) => l.can_swap) ? [{ icon: "straighten", label: t(S.swap), onClick: () => open("swap") }] : []),
                ...(can.pieces ? [{ icon: "add", label: t(S.add), note: t(S.addNote), onClick: () => open("add") }] : []),
              ]}
            />
            {can.cancel ? (
              <button
                type="button"
                onClick={() => open("cancel")}
                className={cn(
                  "mx-auto mt-2 flex min-h-11 items-center gap-1.5 rounded-bk-pill px-4 font-bk-body text-sm font-bold text-bk-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
                  readingRowClass(locale),
                )}
              >
                <MaterialIcon name="close" className="text-lg" />
                {t(S.cancel)}
              </button>
            ) : null}
          </section>
        ) : null}

        <Actions
          locale={locale}
          actions={[
            ...(can.exchange ? [{ icon: "cached", label: t(S.exchange), note: t(S.exchangeNote), onClick: () => open("exchange") }] : []),
            ...(can.problem ? [{ icon: "error", label: t(S.problem), note: t(S.problemNote), onClick: () => open("problem") }] : []),
          ]}
        />

        <section>
          <h2 className={cn("mb-2 font-bk-display text-lg font-black", side)}>{t(S.receipt)}</h2>
          <div className={cn(SOFT_RECEIPT, "divide-y divide-dashed divide-bk-divider px-4")}>
            <ul className="divide-y divide-dashed divide-bk-divider">
              {order.lines.map((l) => (
                <li key={l.index} className={cn("flex items-center gap-3 py-3", readingRowClass(locale))}>
                  <LineImage src={l.image_url} />
                  <span className={cn("min-w-0 flex-1 font-bk-body text-sm font-bold", side)}>
                    {l.name}
                    <span className="block text-[13px] font-normal text-bk-ink-soft">
                      {l.variant_name ? `${l.variant_name} ` : null}
                      <bdi className="tabular-nums">×{l.quantity}</bdi>
                    </span>
                  </span>
                  {money ? (
                    <span className="shrink-0 font-bk-body text-sm font-bold tabular-nums">
                      <bdi>{l.price > 0 ? formatPrice(l.price * l.quantity, locale) : t(S.free)}</bdi>
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
            {money ? (
              <>
                {money.discount > 0 ? <ReceiptRow rtl={rtl} label={t(S.discount)} value={<bdi>−{formatPrice(money.discount, locale)}</bdi>} /> : null}
                {money.adjustment !== 0 ? (
                  <ReceiptRow
                    rtl={rtl}
                    label={t(order.is_replacement ? S.oldPiece : S.adjustment)}
                    value={
                      <bdi>
                        {money.adjustment < 0 ? "−" : "+"}
                        {formatPrice(Math.abs(money.adjustment), locale)}
                      </bdi>
                    }
                  />
                ) : null}
                <ReceiptRow rtl={rtl} label={t(S.delivery)} value={<bdi>{money.delivery_fee > 0 ? formatPrice(money.delivery_fee, locale) : t(S.free)}</bdi>} />
                <ReceiptRow
                  rtl={rtl}
                  strong
                  label={t(money.pay > 0 ? S.doorBack : order.paid ? S.totalPaid : S.total)}
                  value={<bdi>{formatPrice(money.pay || money.total, locale)}</bdi>}
                />
              </>
            ) : null}
          </div>
          {!can.confirm && address ? (
            <div className={cn(SOFT_RECEIPT, "mt-3 divide-y divide-bk-divider px-4")}>
              <Detail icon="call" label={t(S.yourPhone)} value={order.phone} locale={locale} ltr />
              <Detail icon="location_on" label={t(S.yourAddress)} value={address} locale={locale} />
            </div>
          ) : null}
          {order.level === "view" ? <p className={cn("mt-3 font-bk-body text-[13px] text-bk-ink-soft", side)}>{t(S.viewOnly)}</p> : null}
        </section>

        {whatsapp ? <SoftWhatsappLink href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`${t(S.orderNumber)} ${order.number}`)}`} label={t(S.whatsapp)} rtl={rtl} /> : null}

      </div>
      {panel ? (
        <Sheet key={panel} title={t(PANEL_TITLE[panel])} locale={locale} onClose={() => open(null)} full={panel === "door"}>
          {panel === "address" ? <AddressForm {...form} /> : null}
          {panel === "phone" ? <PhoneForm {...form} /> : null}
          {panel === "swap" ? <SwapForm {...form} tenantId={tenantId} /> : null}
          {panel === "add" ? <AddForm {...form} tenantId={tenantId} /> : null}
          {panel === "cancel" ? <CancelForm {...form} onKeep={() => open(null)} /> : null}
          {panel === "exchange" ? <ExchangeForm {...form} tenantId={tenantId} fee={data.exchange_fee} /> : null}
          {panel === "problem" ? <ProblemForm {...form} /> : null}
          {panel === "door" && money ? <DoorCard order={order} money={money} door={data.door} locale={locale} t={t} onWrong={can.problem ? () => open("problem") : null} /> : null}
          {panel === "other_day" || panel === "other_person" || panel === "driver_note" ? <NotHomeForm {...form} choice={panel} /> : null}
        </Sheet>
      ) : null}
    </>
  );
}
