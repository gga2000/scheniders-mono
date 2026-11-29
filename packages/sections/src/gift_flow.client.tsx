"use client";

// Client half of `gift_flow`: the teaser or the product button, and the
// three-step sheet. The schema and the registry entry live in
// `./gift_flow.tsx`, so the definition stays server-safe.

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  GIFT_MESSAGE_MAX,
  IRAQ_GOVERNORATES,
  computeDeliveryFee,
  governorateLabel,
  isValidIraqiMobile,
  normalizeGiftMessage,
  normalizeIraqiMobile,
  pixelContentsFromItems,
  type GiftOccasionId,
  type GiftPayer,
  type GovernorateCode,
  type GovernorateShippingConfig,
  type LocaleCode,
} from "@scheniders/shared";
import { DeliveryChips, useDeliveryOptions, useOpenDeliveryChoice } from "./helpers/delivery-chips.client";
import { deliveryDayLabel, deliveryTimeLabel } from "./helpers/delivery-choice";
import { formatPriceParts } from "./helpers/format";
import { useGiftFlow } from "./helpers/gift-flow-store";
import type { GiftItem } from "./helpers/gift-items";
import { giftString, type GiftStringKey } from "./helpers/gift-strings";
import { isOptimizableImageHost } from "./helpers/image";
import { newPixelEventId, trackPixel } from "./helpers/pixels";
import { readsRtl } from "./helpers/reading";
import { postOrderWithResubmit, readPlacedOrder } from "./helpers/submit-order";
import { cn, PRESSABLE } from "./helpers/utils";

export interface ReadyMessage {
  occasion: GiftOccasionId;
  text: string;
}

/** The sheet's own motion; every rule sits behind no-preference. */
const CSS = `
@keyframes bk-gc-bump{50%{transform:rotate(1deg) scale(1.03)}}
@keyframes bk-gc-blink{50%{opacity:0}}
@keyframes bk-gc-float{50%{transform:rotate(-7deg) translateY(-6px)}}
@keyframes bk-gc-rise{from{transform:translateY(105%)}}
@keyframes bk-gc-card{from{transform:translateY(-60px)}}
@keyframes bk-gc-shut{from{transform:rotateX(180deg)}to{transform:rotateX(0)}}
@keyframes bk-gc-seal{from{transform:scale(0)}to{transform:scale(1)}}
[data-gc="lid"]{transform:rotateX(0)}
@media (prefers-reduced-motion:no-preference){
[data-gift-sheet][open]{animation:bk-gc-rise .55s cubic-bezier(.22,.9,.24,1) both}
[data-gc="bump"]{animation:bk-gc-bump .5s cubic-bezier(.34,1.56,.64,1)}
[data-gc="caret"]{animation:bk-gc-blink 1s steps(2) infinite}
[data-gc="float"]{animation:bk-gc-float 5s ease-in-out infinite}
[data-gc="card"]{animation:bk-gc-card .8s cubic-bezier(.22,.9,.24,1) .2s both}
[data-gc="lid"]{transform:rotateX(180deg);animation:bk-gc-shut .6s cubic-bezier(.22,.9,.24,1) 1s forwards}
[data-gc="seal"]{transform:scale(0);animation:bk-gc-seal .5s cubic-bezier(.34,1.56,.64,1) 1.55s forwards}
}
`;

type Step = 0 | 1 | 2;
type Status = "idle" | "sending" | "checking" | "unconfirmed" | "error";

export interface GiftForm {
  message: string;
  anonymous: boolean;
  to: string;
  toPhone: string;
  governorate: GovernorateCode | "";
  address: string;
  surprise: boolean;
  from: string;
  fromPhone: string;
  payer: GiftPayer;
  extraId: string | null;
}

interface Placed {
  orderNumber: string;
  duplicate: boolean;
  when: string;
}

export function emptyForm(payer: GiftPayer): GiftForm {
  return {
    message: "",
    anonymous: false,
    to: "",
    toPhone: "",
    governorate: "",
    address: "",
    surprise: true,
    from: "",
    fromPhone: "",
    payer,
    extraId: null,
  };
}

function isGovernorate(v: string): v is GovernorateCode {
  return IRAQ_GOVERNORATES.some((g) => g.code === v);
}

/** One key per gift being sent, so a resend never makes a second order. */
function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The ready messages to offer: the occasion's, else the gift's own
 *  occasions', else the first few the merchant wrote. */
export function messagesFor(
  messages: ReadyMessage[],
  occasion: GiftOccasionId | null,
  item: Pick<GiftItem, "occasions"> | null,
): string[] {
  const of = (ids: GiftOccasionId[]) => messages.filter((m) => ids.includes(m.occasion)).map((m) => m.text);
  const picked = occasion ? of([occasion]) : [];
  const fitting = picked.length > 0 ? picked : of(item?.occasions ?? []);
  return (fitting.length > 0 ? fitting : messages.map((m) => m.text)).slice(0, 4);
}

function Price({ amount, locale, className }: { amount: number; locale: LocaleCode; className?: string }) {
  const p = formatPriceParts(amount, locale);
  return (
    <b dir="ltr" className={cn("whitespace-nowrap font-bold tabular-nums [unicode-bidi:isolate]", className)}>
      {p.amount}
      <small className="ms-1 text-[0.72em] font-medium">{p.currency}</small>
    </b>
  );
}

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn("flex-none", className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

const HEART = "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z";
const CLOSE = "M6 6l12 12M18 6L6 18";
const SHIELD = "M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5";

/** The card as it will be printed, filling in as the shopper types. */
export function LiveCard({ form, signature, locale, bump }: { form: GiftForm; signature: string; locale: LocaleCode; bump: number }) {
  const message = form.message.trim();
  const to = form.to.trim();
  const from = form.from.trim();
  const rtl = readsRtl(locale);
  return (
    <div
      key={bump}
      data-gift-live-card
      data-gc={bump > 0 ? "bump" : undefined}
      className="relative mx-auto mb-4 mt-1 flex aspect-[1.45] w-[88%] -rotate-2 flex-col bg-bk-surface p-[22px] pb-4"
      style={{ borderRadius: 18, boxShadow: "0 24px 36px -18px rgba(43,34,51,.45), 0 0 0 1px var(--bk-divider, #eadfee)" }}
    >
      <span aria-hidden className="pointer-events-none absolute inset-2 rounded-xl border border-dashed" style={{ borderColor: "var(--bk-primary, #6f4aa8)", opacity: 0.35 }} />
      <p className="font-bk-body text-xs text-bk-ink-soft">{giftString("to", locale, { name: to || "..." })}</p>
      <p
        data-gift-card-message
        className={cn("mt-1.5 flex-1 overflow-hidden whitespace-pre-line break-words font-bk-display text-[19px] font-medium leading-relaxed", message ? "text-bk-ink" : "text-bk-ink-faint")}
      >
        {message || giftString("card_placeholder", locale)}
        <span aria-hidden data-gc="caret" className="ms-0.5 inline-block h-[1em] w-0.5 align-[-2px]" style={{ background: "var(--bk-primary, #6f4aa8)" }} />
      </p>
      <p data-gift-card-from className={cn("font-bk-display text-sm text-bk-primary", rtl ? "text-left" : "text-right")}>
        {form.anonymous ? signature : giftString("from", locale, { name: from || "..." })}
      </p>
    </div>
  );
}

function Toggle({ on, onChange, title, hint, locale }: { on: boolean; onChange: () => void; title: string; hint: string; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onChange}
      className={cn("mb-2.5 flex w-full items-center justify-between gap-3 rounded-[18px] bg-bk-surface-alt px-3.5 py-3 font-bk-body", rtl ? "flex-row-reverse text-right" : "text-left")}
    >
      <span className="text-sm font-semibold leading-normal text-bk-ink">
        <span data-i18n-field className="block">{title}</span>
        <small data-i18n-field className="block text-xs font-normal text-bk-ink-soft">{hint}</small>
      </span>
      <i
        aria-hidden
        className="relative h-7 w-[46px] flex-none rounded-full transition-colors duration-300 motion-reduce:transition-none"
        style={{ background: on ? "var(--bk-primary, #6f4aa8)" : "var(--bk-divider, #d8cce2)" }}
      >
        <span
          className="absolute top-[3px] size-[22px] rounded-full bg-bk-surface shadow transition-[left] duration-300 motion-reduce:transition-none"
          // The knob sits at the reading start when off and slides to the end.
          style={{ left: on !== rtl ? 21 : 3 }}
        />
      </i>
    </button>
  );
}

function Field({
  label,
  children,
  locale,
}: {
  label: string;
  children: (id: string) => ReactNode;
  locale: LocaleCode;
}) {
  const id = useId();
  return (
    <div className="mb-2">
      <label htmlFor={id} data-i18n-field className={cn("mx-1 mb-1 block font-bk-body text-[12.5px] font-semibold text-bk-ink", readsRtl(locale) ? "text-right" : "text-left")}>
        {label}
      </label>
      {children(id)}
    </div>
  );
}

const INPUT =
  "h-[52px] w-full rounded-2xl border-0 bg-bk-surface-alt px-4 font-bk-body text-base font-medium text-bk-ink outline-none focus:bg-bk-surface focus:shadow-[inset_0_0_0_2px_var(--bk-ink,#2b2233)]";

function Sheet({
  open,
  onClose,
  title,
  step,
  showProgress,
  locale,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  step: Step;
  showProgress: boolean;
  locale: LocaleCode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const rtl = readsRtl(locale);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      const prev = document.documentElement.style.overflow;
      document.documentElement.style.overflow = "hidden";
      return () => {
        document.documentElement.style.overflow = prev;
      };
    }
    if (dialog.open) dialog.close();
    return undefined;
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-gift-sheet
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain bg-bk-surface p-0 text-bk-ink backdrop:bg-[rgba(43,34,51,0.45)] [scrollbar-width:none] sm:mx-auto sm:max-w-md"
      style={{ borderRadius: "34px 34px 0 0" }}
    >
      <div className="px-[18px] pb-[22px] pt-2.5">
        <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded bg-bk-divider" />
        <div className={cn("mb-1.5 flex items-center justify-between", rtl && "flex-row-reverse")}>
          <h2 id={titleId} className="font-bk-display text-[23px] font-bold leading-snug">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={giftString("close", locale)}
            className="grid size-9 place-items-center rounded-full bg-bk-surface-alt"
          >
            <Icon d={CLOSE} className="size-[15px]" />
          </button>
        </div>
        {showProgress && (
          <div
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={step + 1}
            aria-label={giftString("step_of", locale, { n: step + 1 })}
            className={cn("mb-3.5 mt-0.5 flex gap-1.5", rtl && "flex-row-reverse")}
          >
            {[0, 1, 2].map((i) => (
              <i
                key={i}
                className="h-[5px] flex-1 rounded transition-colors duration-500 motion-reduce:transition-none"
                style={{ background: i <= step ? "var(--bk-primary, #6f4aa8)" : "var(--bk-divider, #eadfee)" }}
              />
            ))}
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}

function Envelope({ message }: { message: string }) {
  return (
    <div aria-hidden className="relative mx-auto mb-[22px] mt-4 h-[122px] w-[180px] [perspective:600px]">
      <i className="absolute inset-0 rounded-xl bg-bk-surface-alt" />
      <div data-gc="card" className="absolute inset-x-3.5 top-2.5 h-24 overflow-hidden whitespace-pre-line break-words rounded-lg bg-bk-surface p-2.5 font-bk-display text-xs leading-relaxed text-bk-ink shadow">
        {message}
      </div>
      <i
        className="absolute inset-x-0 bottom-0 h-[78px] rounded-b-xl"
        style={{ background: "var(--bk-primary, #6f4aa8)", clipPath: "polygon(0 0,50% 48%,100% 0,100% 100%,0 100%)" }}
      />
      <i
        data-gc="lid"
        className="absolute inset-x-0 top-0 z-[2] h-[70px] origin-top"
        style={{ background: "var(--bk-primary-hover, #8c68c4)", clipPath: "polygon(0 0,100% 0,50% 100%)" }}
      />
      <i data-gc="seal" className="absolute left-1/2 top-[52px] z-[3] -ml-[17px] grid size-[34px] place-items-center rounded-full shadow" style={{ background: "#c9a04a", color: "var(--bk-surface, #fcf8f5)" }}>
        <Icon d={HEART} className="size-4" />
      </i>
    </div>
  );
}

export function GiftFlowClient({
  mode,
  tenantId,
  locale,
  items,
  extras,
  messages,
  payers,
  transferHint,
  teaser,
  anonymousSignature,
  schedule,
  shipping,
}: {
  mode: "teaser" | "product";
  tenantId: string;
  locale: LocaleCode;
  items: GiftItem[];
  extras: GiftItem[];
  messages: ReadyMessage[];
  payers: GiftPayer[];
  transferHint: string;
  teaser: { heading: string; body: string; card: string };
  anonymousSignature: string;
  schedule: unknown;
  shipping: GovernorateShippingConfig | null;
}) {
  const productId = useGiftFlow((s) => s.productId);
  const occasion = useGiftFlow((s) => s.occasion);
  const openFlow = useGiftFlow((s) => s.open);
  const closeFlow = useGiftFlow((s) => s.close);
  const rtl = readsRtl(locale);
  const align = rtl ? "text-right" : "text-left";
  const s = (key: GiftStringKey, vars?: Record<string, string | number>) => giftString(key, locale, vars);

  // Say "a gift flow is here" so rail cards open this sheet.
  useEffect(() => useGiftFlow.getState().mount(), []);
  useEffect(() => () => useGiftFlow.getState().close(), []);

  const item = items.find((i) => i.id === productId) ?? null;
  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<GiftForm>(() => emptyForm(payers[0] ?? "recipient"));
  const [bump, setBump] = useState(0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [placed, setPlaced] = useState<Placed | null>(null);
  const keyRef = useRef<string | null>(null);
  const eventRef = useRef<string | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const options = useDeliveryOptions(schedule);
  const when = useOpenDeliveryChoice(tenantId, options);
  const needsWhen = options !== null && options.length > 0;
  const whenLabel = when ? `${deliveryDayLabel(when, locale)}، ${deliveryTimeLabel(when, locale)}` : "";

  // A new gift starts a new card; the same gift reopened keeps what was typed.
  const lastItem = useRef<string | null>(null);
  useEffect(() => {
    if (!productId || productId === lastItem.current) return;
    lastItem.current = productId;
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setForm((f) => ({ ...emptyForm(payers[0] ?? "recipient"), from: f.from, fromPhone: f.fromPhone }));
    setStep(0);
    setError("");
    setStatus("idle");
    setPlaced(null);
    setBump(0);
    keyRef.current = null;
    eventRef.current = null;
  }, [productId, payers]);

  const close = () => {
    closeFlow();
    if (placed) {
      // A sent gift is done; the next tap starts a fresh one.
      lastItem.current = null;
    }
    triggerRef.current?.focus();
  };

  const set = <K extends keyof GiftForm>(key: K, value: GiftForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setError("");
  };

  const extra = extras.find((e) => e.id === form.extraId && e.id !== item?.id) ?? null;
  const offeredExtras = extras.filter((e) => e.id !== item?.id);
  const subtotal = (item?.price ?? 0) + (extra?.price ?? 0);
  const fee = form.governorate
    ? computeDeliveryFee(subtotal, extra ? 2 : 1, { shipping, governorate: form.governorate })
    : 0;
  const total = subtotal + fee;
  const suggestions = messagesFor(messages, occasion, item);

  const next = () => {
    if (step === 0) {
      setStep(1);
      return;
    }
    if (step === 1) {
      if (form.to.trim().length < 2 || !form.governorate || form.address.trim().length < 2) {
        setError(s("need_recipient"));
        return;
      }
      if (!isValidIraqiMobile(form.toPhone)) {
        setError(s("bad_phone"));
        return;
      }
      if (needsWhen && !when) {
        setError(s("need_when"));
        return;
      }
      setStep(2);
    }
  };

  const send = async () => {
    if (!item || status === "sending" || status === "checking") return;
    if (form.from.trim().length < 2 || !form.fromPhone.trim()) {
      setError(s("need_sender"));
      return;
    }
    const phone = normalizeIraqiMobile(form.fromPhone);
    const toPhone = normalizeIraqiMobile(form.toPhone);
    if (!phone || !toPhone) {
      setError(s("bad_phone"));
      return;
    }
    if (!form.governorate) {
      setStep(1);
      setError(s("need_recipient"));
      return;
    }
    keyRef.current ??= newIdempotencyKey();
    eventRef.current ??= newPixelEventId();
    const lines = [item, ...(extra ? [extra] : [])].map((i) => ({
      product_id: i.id,
      variant_id: null,
      name: i.name,
      variant_name: null,
      price: i.price,
      quantity: 1,
    }));
    const message = normalizeGiftMessage(form.message);
    const body = JSON.stringify({
      tenant_id: tenantId,
      customer_name: form.from.trim(),
      phone,
      governorate_code: form.governorate,
      city: governorateLabel(form.governorate, locale),
      address_details: form.address.trim(),
      payment_method: "cod",
      items: lines,
      subtotal,
      locale,
      idempotency_key: keyRef.current,
      event_id: eventRef.current,
      ...(when ? { delivery: { date: when.date, window_id: when.window_id } } : {}),
      gift: {
        message,
        anonymous: form.anonymous,
        surprise: form.surprise,
        recipient_name: form.to.trim(),
        recipient_phone: toPhone,
        payer: form.payer,
      },
    });
    setStatus("sending");
    setError("");
    const outcome = await postOrderWithResubmit("/api/checkout/orders", body, {
      onResubmit: () => setStatus("checking"),
    });
    if (outcome.kind === "unconfirmed") {
      // The key stays, so another tap asks about this order, never a second.
      setStatus("unconfirmed");
      setError(s("unconfirmed"));
      return;
    }
    if (!outcome.ok) {
      const d = outcome.data;
      const said = typeof d === "object" && d !== null && "error" in d && typeof d.error === "string" ? d.error : "";
      setStatus("error");
      setError(said || s("failed"));
      return;
    }
    const data = readPlacedOrder(outcome.data);
    if (data.duplicate !== true && eventRef.current) {
      trackPixel("Purchase", pixelContentsFromItems(lines), eventRef.current);
    }
    keyRef.current = null;
    eventRef.current = null;
    setStatus("idle");
    setForm((f) => ({ ...f, message }));
    setPlaced({ orderNumber: data.orderNumber ?? "", duplicate: data.duplicate === true, when: whenLabel });
  };

  const busy = status === "sending" || status === "checking";
  const titles: Record<Step, GiftStringKey> = { 0: "card_title", 1: "who_title", 2: "you_title" };
  const bigButton = cn(
    "h-[58px] w-full rounded-full font-bk-display text-[19px] font-semibold disabled:opacity-60",
    PRESSABLE,
  );
  const primary = { background: "var(--bk-primary, #6f4aa8)", color: "var(--bk-on-primary, #fff)" };

  const picked = item && (
    <div className={cn("mb-3 flex items-center gap-3 rounded-[22px] bg-bk-surface-alt p-2", rtl ? "flex-row-reverse pl-3.5" : "pr-3.5")}>
      <span className="relative size-[58px] flex-none">
        {item.image && <Image src={item.image} alt="" fill sizes="58px" unoptimized={!isOptimizableImageHost(item.image)} className="object-contain" />}
      </span>
      <p className={cn("min-w-0 flex-1 font-bk-body text-[15px] font-semibold leading-normal", align)}>
        <span data-i18n-field className="block">{item.name}</span>
        {item.line && <span data-i18n-field className="block text-xs font-normal text-bk-ink-soft">{item.line}</span>}
      </p>
      <Price amount={item.price} locale={locale} />
    </div>
  );

  const body = !item ? null : placed ? (
    <div data-gift-done className="px-1.5 pb-2.5 pt-3 text-center">
      <Envelope message={form.message || teaser.card} />
      <p className="mb-3.5 mt-1.5 font-bk-body text-sm leading-loose text-bk-ink-soft">
        {placed.duplicate
          ? s("done_duplicate")
          : placed.when
            ? s("done_body", { name: form.to.trim(), when: placed.when, phone: normalizeIraqiMobile(form.fromPhone) ?? form.fromPhone })
            : s("done_body_plain", { name: form.to.trim(), phone: normalizeIraqiMobile(form.fromPhone) ?? form.fromPhone })}
        {!placed.duplicate && form.surprise && <> {s("done_surprise")}</>}
      </p>
      {placed.orderNumber && (
        <p data-i18n-field className="mb-3.5 font-bk-body text-xs font-semibold text-bk-ink-soft">
          {s("order_number", { n: placed.orderNumber })}
        </p>
      )}
      <button type="button" onClick={close} className={bigButton} style={primary}>
        {s("back_to_store")}
      </button>
    </div>
  ) : step === 0 ? (
    <div data-gift-step="card">
      <LiveCard form={form} signature={anonymousSignature} locale={locale} bump={bump} />
      {suggestions.length > 0 && (
        <div
          role="group"
          aria-label={s("ready_messages")}
          className={cn("-mx-[18px] mb-2.5 flex gap-1.5 overflow-x-auto px-[18px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", rtl && "flex-row-reverse")}
        >
          {suggestions.map((text) => (
            <button
              key={text}
              type="button"
              dir="auto"
              data-gift-ready={text}
              onClick={() => {
                set("message", normalizeGiftMessage(text));
                setBump((b) => b + 1);
              }}
              className="max-w-[250px] flex-none truncate rounded-full px-3.5 py-[9px] font-bk-body text-[13px] font-semibold"
              style={{ background: "var(--bk-primary-soft, #e7dcf5)", color: "var(--bk-ink, #4a2f78)" }}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <Field label={s("message_label")} locale={locale}>
        {(id) => (
          <textarea
            id={id}
            dir={rtl ? "rtl" : "ltr"}
            value={form.message}
            maxLength={GIFT_MESSAGE_MAX}
            placeholder={s("message_hint")}
            onChange={(e) => set("message", e.target.value.slice(0, GIFT_MESSAGE_MAX))}
            className="min-h-[84px] w-full resize-none rounded-[18px] border-0 bg-bk-surface-alt px-4 py-3 font-bk-body text-base font-medium leading-relaxed text-bk-ink outline-none focus:bg-bk-surface focus:shadow-[inset_0_0_0_2px_var(--bk-ink,#2b2233)]"
          />
        )}
      </Field>
      <p data-gift-count className={cn("mx-1 mb-2.5 font-bk-body text-xs tabular-nums text-bk-ink-soft", rtl ? "text-left" : "text-right")}>
        <span dir="ltr">
          {Array.from(form.message).length} / {GIFT_MESSAGE_MAX}
        </span>
      </p>
      <Toggle
        on={form.anonymous}
        onChange={() => {
          set("anonymous", !form.anonymous);
          setBump((b) => b + 1);
        }}
        title={s("anonymous")}
        hint={s("anonymous_hint", { sign: anonymousSignature })}
        locale={locale}
      />
      <button type="button" onClick={next} className={bigButton} style={primary}>
        {s("next_who")}
      </button>
    </div>
  ) : step === 1 ? (
    <div data-gift-step="who">
      {picked}
      <Field label={s("recipient_name")} locale={locale}>
        {(id) => <input id={id} dir={rtl ? "rtl" : "ltr"} autoComplete="off" value={form.to} onChange={(e) => set("to", e.target.value)} className={INPUT} />}
      </Field>
      <Field label={s("recipient_phone")} locale={locale}>
        {(id) => (
          <input
            id={id}
            dir="ltr"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="07XX XXX XXXX"
            value={form.toPhone}
            onChange={(e) => set("toPhone", e.target.value)}
            className={cn(INPUT, rtl ? "text-right" : "text-left")}
          />
        )}
      </Field>
      <Field label={s("governorate")} locale={locale}>
        {(id) => (
          <select
            id={id}
            value={form.governorate}
            onChange={(e) => set("governorate", isGovernorate(e.target.value) ? e.target.value : "")}
            className={cn(INPUT, "appearance-none", align)}
          >
            <option value="">{s("choose_governorate")}</option>
            {IRAQ_GOVERNORATES.map((g) => (
              <option key={g.code} value={g.code}>
                {governorateLabel(g.code, locale)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label={s("address")} locale={locale}>
        {(id) => (
          <input id={id} dir={rtl ? "rtl" : "ltr"} autoComplete="off" placeholder={s("address_hint")} value={form.address} onChange={(e) => set("address", e.target.value)} className={INPUT} />
        )}
      </Field>
      {needsWhen && options && (
        <div className="mb-2">
          <p id="gift-when" className="mx-1 mb-1.5 mt-3 font-bk-body text-[12.5px] font-semibold">
            {s("when")}
          </p>
          <DeliveryChips tenantId={tenantId} options={options} selected={when} locale={locale} labelledBy="gift-when" invalid={error === s("need_when")} />
        </div>
      )}
      <div className="mt-3">
        <Toggle on={form.surprise} onChange={() => set("surprise", !form.surprise)} title={s("surprise")} hint={s("surprise_hint")} locale={locale} />
      </div>
      <button type="button" onClick={next} className={bigButton} style={primary}>
        {s("next_you")}
      </button>
    </div>
  ) : (
    <div data-gift-step="you">
      <Field label={s("your_name")} locale={locale}>
        {(id) => <input id={id} dir={rtl ? "rtl" : "ltr"} autoComplete="name" value={form.from} onChange={(e) => set("from", e.target.value)} className={INPUT} />}
      </Field>
      <Field label={s("your_phone")} locale={locale}>
        {(id) => (
          <input
            id={id}
            dir="ltr"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="07XX XXX XXXX"
            value={form.fromPhone}
            onChange={(e) => set("fromPhone", e.target.value)}
            className={cn(INPUT, rtl ? "text-right" : "text-left")}
          />
        )}
      </Field>
      {payers.length > 1 && (
        <>
          <p className="mx-1 mb-1.5 mt-3 font-bk-body text-[12.5px] font-semibold">{s("how_pay")}</p>
          <div role="radiogroup" aria-label={s("how_pay")} className="grid gap-2">
            {payers.map((p) => {
              const on = form.payer === p;
              const hint = p === "sender" ? transferHint || s("pay_sender_hint") : s("pay_recipient_hint");
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-gift-payer={p}
                  onClick={() => set("payer", p)}
                  className={cn("flex items-center gap-3 rounded-[18px] px-3.5 py-3 font-bk-body transition-shadow duration-300 motion-reduce:transition-none", rtl ? "flex-row-reverse text-right" : "text-left")}
                  style={{
                    background: on ? "var(--bk-surface, #fcf8f5)" : "var(--bk-surface-alt, #f1e9f5)",
                    boxShadow: on ? "inset 0 0 0 2px var(--bk-primary, #6f4aa8)" : "inset 0 0 0 2px transparent",
                  }}
                >
                  <i
                    aria-hidden
                    className="size-[22px] flex-none rounded-full transition-shadow duration-300 motion-reduce:transition-none"
                    style={{ boxShadow: on ? "inset 0 0 0 7px var(--bk-primary, #6f4aa8)" : "inset 0 0 0 2px var(--bk-divider, #cfc3d8)" }}
                  />
                  <span className="min-w-0 flex-1">
                    <b data-i18n-field className="block text-[14.5px] leading-normal">{s(p === "sender" ? "pay_sender" : "pay_recipient")}</b>
                    <small data-i18n-field className="block text-xs leading-relaxed text-bk-ink-soft">{hint}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {offeredExtras.map((e) => {
        const on = form.extraId === e.id;
        return (
          <button
            key={e.id}
            type="button"
            aria-pressed={on}
            data-gift-extra={e.id}
            onClick={() => set("extraId", on ? null : e.id)}
            className={cn("mt-3 flex w-full items-center gap-3 rounded-[20px] p-2 font-bk-body", rtl ? "flex-row-reverse pl-3.5 text-right" : "pr-3.5 text-left")}
            style={{ background: "var(--bk-primary-soft, #f9e4e6)" }}
          >
            <span className="relative size-[54px] flex-none">
              {e.image && <Image src={e.image} alt="" fill sizes="54px" unoptimized={!isOptimizableImageHost(e.image)} className="object-contain" />}
            </span>
            <span className="min-w-0 flex-1 text-sm font-semibold leading-normal">
              <span data-i18n-field className="block">{s("add_extra", { name: e.name })}</span>
              {e.line && <small data-i18n-field className="block text-xs font-normal text-bk-ink-soft">{e.line}</small>}
            </span>
            <span
              className="flex h-[34px] flex-none items-center gap-1 rounded-full px-3 text-[13px] font-semibold"
              style={on ? { background: "var(--bk-ink, #2b2233)", color: "var(--bk-surface, #fcf8f5)" } : { background: "var(--bk-surface, #fcf8f5)" }}
            >
              {on ? s("added") : <Price amount={e.price} locale={locale} className="text-[13px]" />}
            </span>
          </button>
        );
      })}
      <div data-gift-summary className="my-3 grid gap-[7px] rounded-[20px] bg-bk-surface-alt px-4 py-3.5 font-bk-body text-sm">
        {[
          { label: item.name, value: <Price amount={item.price} locale={locale} /> },
          ...(extra ? [{ label: extra.name, value: <Price amount={extra.price} locale={locale} /> }] : []),
          { label: s("delivery"), value: <Price amount={fee} locale={locale} /> },
          ...(whenLabel ? [{ label: s("arrives"), value: <span data-i18n-field>{whenLabel}</span> }] : []),
        ].map((row, i) => (
          <div key={i} className={cn("flex items-baseline justify-between gap-2.5", rtl && "flex-row-reverse")}>
            <span data-i18n-field className="min-w-0">{row.label}</span>
            {row.value}
          </div>
        ))}
        <div
          className={cn("mt-[3px] flex items-baseline justify-between gap-2.5 border-t-[1.5px] border-dashed pt-2.5 text-[15px] font-semibold", rtl && "flex-row-reverse")}
          style={{ borderColor: "var(--bk-divider, #d6c8e0)" }}
        >
          <span>{s("total")}</span>
          <Price amount={total} locale={locale} className="text-[22px]" />
        </div>
      </div>
      <button type="button" onClick={() => void send()} disabled={busy} data-gift-send className={bigButton} style={primary}>
        {status === "checking" ? s("checking") : busy ? s("sending") : s("send")}
      </button>
      <p className={cn("mt-3 flex items-start gap-2 font-bk-body text-[12.5px] leading-relaxed text-bk-ink-soft", rtl && "flex-row-reverse text-right")}>
        <Icon d={SHIELD} className="mt-0.5 size-[17px] text-bk-success" />
        <span data-i18n-field>{form.payer === "sender" ? s("calm_sender") : s("calm_recipient")}</span>
      </p>
    </div>
  );

  const openFirst = () => {
    const target = document.getElementById("occasion");
    if (target) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
      return;
    }
    const first = items.find((i) => !i.soldOut && !i.soldByVariant);
    if (first) openFlow(first.id);
  };

  const productItem = mode === "product" ? items[0] : undefined;

  return (
    <>
      <style>{CSS}</style>
      {mode === "teaser" ? (
        teaser.heading || teaser.body ? (
          <section data-gift-teaser className="px-[18px] pt-9">
            <div
              className="relative mx-auto min-h-[170px] max-w-3xl overflow-hidden px-5 py-[22px]"
              style={{ background: "var(--bk-primary, #6f4aa8)", color: "var(--bk-on-primary, #fff)", borderRadius: 34 }}
            >
              <div className={cn("relative z-[1] flex flex-col", rtl ? "items-end text-right" : "items-start text-left")}>
                {teaser.heading && <h3 className="font-bk-display text-2xl font-bold leading-normal">{teaser.heading}</h3>}
                {teaser.body && <p className="mt-1 max-w-[190px] font-bk-body text-[13.5px] leading-loose opacity-90">{teaser.body}</p>}
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={openFirst}
                    className={cn("mt-3 inline-flex h-10 items-center rounded-full px-4 font-bk-body text-sm font-semibold", PRESSABLE)}
                    style={{ background: "color-mix(in srgb, var(--bk-on-primary, #ffffff) 20%, transparent)" }}
                  >
                    {s("write_card")}
                  </button>
                )}
              </div>
              {teaser.card && (
                <div
                  aria-hidden
                  data-gc="float"
                  className={cn("absolute -bottom-[26px] h-[104px] w-[136px] rotate-[-9deg] bg-bk-surface px-3 py-3.5 font-bk-display text-sm leading-relaxed text-bk-ink", rtl ? "-left-4" : "-right-4")}
                  style={{ borderRadius: 14, boxShadow: "0 20px 30px -12px rgba(0,0,0,.35)" }}
                >
                  <span className="pointer-events-none absolute inset-1.5 rounded-[9px] border border-dashed" style={{ borderColor: "var(--bk-primary, #6f4aa8)", opacity: 0.35 }} />
                  <span data-i18n-field className="relative line-clamp-3 block">{teaser.card}</span>
                </div>
              )}
            </div>
          </section>
        ) : null
      ) : productItem ? (
        <div data-gift-cta className="px-bk-md py-bk-sm">
          <button
            type="button"
            disabled={productItem.soldOut}
            onClick={() => openFlow(productItem.id)}
            className={cn("mx-auto flex h-[58px] w-full max-w-3xl items-center justify-center gap-2 rounded-full font-bk-display text-[19px] font-semibold disabled:opacity-60", rtl && "flex-row-reverse", PRESSABLE)}
            style={primary}
          >
            <Icon d={HEART} className="size-5" />
            {productItem.soldOut ? s("sold_out") : s("give_name", { name: productItem.name })}
          </button>
        </div>
      ) : null}
      <Sheet open={item !== null} onClose={close} title={placed ? s("done_title") : s(titles[step])} step={step} showProgress={!placed} locale={locale}>
        {body}
        {error && !placed && (
          <p role="alert" className={cn("mx-1 mt-2 font-bk-body text-[12.5px] font-semibold text-bk-danger", align)}>
            {error}
          </p>
        )}
        {!placed && step > 0 && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setStep((st) => (st === 2 ? 1 : 0));
            }}
            className="mt-2 block w-full py-2 text-center font-bk-body text-sm font-semibold text-bk-ink-soft underline underline-offset-4"
          >
            {s("back")}
          </button>
        )}
      </Sheet>
    </>
  );
}
