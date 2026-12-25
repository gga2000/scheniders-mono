"use client";

// Client half of `gift_flow`: the teaser or the product button, and the
// three-step sheet. The schema and the registry entry live in
// `./gift_flow.tsx`, so the definition stays server-safe.
//
// The document is LTR in every locale: in Arabic each row takes a
// right-to-left direction (`[direction:rtl]`), never a reversed row, which
// would leave a scrolling row's overflow out of reach.

import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  GIFT_MESSAGE_MAX,
  IRAQ_GOVERNORATES,
  computeDeliveryFee,
  offerBasketDiscount,
  offerDeliveryFee,
  governorateLabel,
  isValidIraqiMobile,
  normalizeGiftMessage,
  normalizeIraqiMobile,
  pixelContentsFromItems,
  type DeliveryOption,
  type GiftOccasionId,
  type GiftPayer,
  type GovernorateCode,
  type GovernorateShippingConfig,
  type LiveOffers,
  type LocaleCode,
} from "@scheniders/shared";
import { DeliveryChips, useDeliveryOptions, useOpenDeliveryChoice } from "./helpers/delivery-chips.client";
import { deliveryDayLabel, deliveryTimeLabel } from "./helpers/delivery-choice";
import { formatPrice, formatPriceParts } from "./helpers/format";
import { useGiftFlow } from "./helpers/gift-flow-store";
import type { GiftItem } from "./helpers/gift-items";
import { giftString, type GiftStringKey } from "./helpers/gift-strings";
import { isOptimizableImageHost } from "./helpers/image";
import { orderKeyFor, readOrderRefusal, refusalMessage, useAgreedTotal, type CheckoutIssue, type OrderKey } from "./helpers/order-submission";
import { trackPixel } from "./helpers/pixels";
import { readsRtl } from "./helpers/reading";
import { offersChanged, offersShown } from "./helpers/offer-basket";
import { postOrderWithResubmit, readPlacedOrder } from "./helpers/submit-order";
import { cn, PRESSABLE } from "./helpers/utils";
import { VariantSelect } from "./helpers/variant-select";
import { focusVariantPicker, stockLeftFor, useSelectedVariant, variantPickerAnchor, type VariantSource } from "./helpers/variant-store";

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

/** The gift as the sheet sends it: the product, or the size or colour of
 *  it the shopper picked, with that one's own price and photo. */
interface SheetItem extends GiftItem {
  variantId: string | null;
  variantName: string | null;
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

/** One product, or one size or colour of it. */
function lineId(productId: string, variantId: string | null): string {
  return `${productId}:${variantId ?? ""}`;
}

function isGovernorate(v: string): v is GovernorateCode {
  return IRAQ_GOVERNORATES.some((g) => g.code === v);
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

/** The day and the window, joined with the language's own comma:
 *  «اليوم، 10 إلى 1 الظهر», "Today, 10 am–1 pm". Inside an English
 *  sentence "today" and "tomorrow" lose their capital; a weekday keeps it. */
export function whenText(option: Pick<DeliveryOption, "offset" | "weekday" | "from" | "to">, locale: LocaleCode, inSentence = false): string {
  const day = deliveryDayLabel(option, locale);
  const lead = inSentence && locale === "en" && option.offset <= 1 ? day.toLowerCase() : day;
  return `${lead}${locale === "en" ? "," : "،"} ${deliveryTimeLabel(option, locale)}`;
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
const CHEVRON = "M6 9l6 6 6-6";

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
      <p data-gift-card-from className={cn("font-bk-display text-sm text-bk-primary-text", rtl ? "text-left" : "text-right")}>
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
      className={cn("mb-2.5 flex w-full items-center justify-between gap-3 rounded-[18px] bg-bk-surface-alt px-3.5 py-3 font-bk-body", rtl ? "text-right [direction:rtl]" : "text-left")}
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
  // Each step starts at its top: the next one's first field, not the
  // spot the last one was left scrolled to.
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
  }, [step]);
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
      <div className="px-[18px] pb-[22px]">
        {/* The grip, the title, the close button and the steps stay in view
            while a long step scrolls under them. */}
        <div data-gift-sheet-head className={cn("sticky top-0 z-10 -mx-[18px] bg-bk-surface px-[18px] pt-2.5", showProgress && "pb-3.5")}>
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded bg-bk-divider" />
          <div className={cn("mb-1.5 flex items-center justify-between", rtl && "[direction:rtl]")}>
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
              className={cn("mt-0.5 flex gap-1.5", rtl && "[direction:rtl]")}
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
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** The card going into its envelope: the shopper's own words, or, with
 *  none written, who it is for. Never a sample message. */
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
  variantSource,
  pickerOnPage,
  occasionOnPage,
  extras,
  messages,
  payers,
  transferHint,
  teaser,
  anonymousSignature,
  schedule,
  shipping,
  offers,
}: {
  mode: "teaser" | "product";
  tenantId: string;
  locale: LocaleCode;
  items: GiftItem[];
  /** Product page, a product sold in sizes or colours: what the choice
   *  reads. Null otherwise. */
  variantSource: VariantSource | null;
  /** The page carries a picker section (known on the server). */
  pickerOnPage: boolean;
  /** The home page carries the occasion picker: the teaser's button takes
   *  the shopper to its gifts. */
  occasionOnPage: boolean;
  extras: GiftItem[];
  messages: ReadyMessage[];
  payers: GiftPayer[];
  transferHint: string;
  teaser: { heading: string; body: string; card: string };
  anonymousSignature: string;
  schedule: unknown;
  shipping: GovernorateShippingConfig | null;
  /** The shop's live offers: free or cheaper delivery comes off the fee. */
  offers: LiveOffers | null;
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

  // The product page's choice of size or colour (none in the teaser). A
  // product sold that way is sent as the one picked, at its own price; the
  // sheet does not open for it until one is.
  const chosen = useSelectedVariant(variantSource);
  // What the server corrected on an earlier try: the price it charges for a
  // product (or its size), and extras no longer sold.
  const [livePrices, setLivePrices] = useState<Readonly<Record<string, number>>>({});
  const [endedExtras, setEndedExtras] = useState<readonly string[]>([]);
  const picked = items.find((i) => i.id === productId) ?? null;
  const pickedVariant = picked && picked.id === variantSource?.id ? chosen.variant : null;
  const pagePriced: SheetItem | null =
    !picked || (picked.soldByVariant && !pickedVariant)
      ? null
      : pickedVariant
        ? {
            ...picked,
            price: pickedVariant.price,
            image: pickedVariant.image_url ?? picked.image,
            variantId: pickedVariant.id,
            variantName: pickedVariant.name,
          }
        : { ...picked, variantId: null, variantName: null };
  const item: SheetItem | null = pagePriced && {
    ...pagePriced,
    price: livePrices[lineId(pagePriced.id, pagePriced.variantId)] ?? pagePriced.price,
  };
  const [askVariant, setAskVariant] = useState(false);
  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<GiftForm>(() => emptyForm(payers[0] ?? "recipient"));
  const [bump, setBump] = useState(0);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [placed, setPlaced] = useState<Placed | null>(null);
  // The gift being sent: the same gift keeps its key, so a resend never makes
  // a second order, and a changed one gets a new key (orderKeyFor).
  const keyRef = useRef<OrderKey | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const whenId = useId();
  const optionId = useId();

  const options = useDeliveryOptions(schedule);
  const when = useOpenDeliveryChoice(tenantId, options);
  const needsWhen = options !== null && options.length > 0;
  const whenLabel = when ? whenText(when, locale) : "";

  // A new gift starts a new card; the same gift reopened keeps what was typed.
  const lastItem = useRef<string | null>(null);
  useEffect(() => {
    if (!productId) return;
    // Words written on the page's own card come with the gift.
    const draft = useGiftFlow.getState().draft;
    if (productId === lastItem.current) {
      if (draft) setForm((f) => ({ ...f, message: draft }));
      return;
    }
    lastItem.current = productId;
    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setForm((f) => ({ ...emptyForm(payers[0] ?? "recipient"), message: draft, from: f.from, fromPhone: f.fromPhone }));
    setStep(0);
    setError("");
    setStatus("idle");
    setPlaced(null);
    setBump(0);
    keyRef.current = null;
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

  const offeredExtras = extras
    .filter((e) => e.id !== item?.id && !endedExtras.includes(e.id))
    .map((e) => ({ ...e, price: livePrices[lineId(e.id, null)] ?? e.price }));
  const extra = offeredExtras.find((e) => e.id === form.extraId) ?? null;
  const subtotal = (item?.price ?? 0) + (extra?.price ?? 0);
  // The server found the gift costs more than the sheet worked out: once
  // told, the sender agrees to the server's numbers with the next tap.
  const { agreed, setAgreed } = useAgreedTotal(
    JSON.stringify([item?.id, item?.variantId, item?.price, extra?.id, extra?.price]),
    form.governorate,
  );
  const pageFee = form.governorate
    ? offerDeliveryFee(
        computeDeliveryFee(subtotal, extra ? 2 : 1, { shipping, governorate: form.governorate }),
        offers,
        [
          ...(item ? [{ productId: item.id, unitPrice: item.price, quantity: 1 }] : []),
          ...(extra ? [{ productId: extra.id, unitPrice: extra.price, quantity: 1 }] : []),
        ],
        form.governorate,
        new Date(),
      ).fee
    : 0;
  // The shop's offer these lines meet ("5% off in Basra"), once a
  // governorate is picked: the checkout takes it off the gift's price.
  const offerOff = form.governorate
    ? offerBasketDiscount(
        offers,
        [
          ...(item ? [{ productId: item.id, unitPrice: item.price, quantity: 1 }] : []),
          ...(extra ? [{ productId: extra.id, unitPrice: extra.price, quantity: 1 }] : []),
        ],
        form.governorate,
        new Date(),
      ).amount
    : 0;
  const fee = agreed ? agreed.deliveryFee : pageFee;
  const total = agreed ? agreed.total : subtotal - Math.min(offerOff, subtotal) + fee;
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

  /** Take the server's corrections: its price for the gift or the extra, and
   *  an extra it no longer sells off the gift. Returns what to say, or null
   *  when no line was refused. */
  const adoptCorrections = (issues: readonly CheckoutIssue[], gift: SheetItem, addOn: GiftItem | null): string | null => {
    let message: string | null = null;
    for (const issue of issues) {
      const line = issue.product_id === gift.id ? gift : issue.product_id === addOn?.id ? addOn : null;
      if (!line) continue;
      const newPrice = issue.reason === "price_changed" ? issue.new_price : undefined;
      if (newPrice !== undefined) {
        const id = lineId(line.id, line === gift ? gift.variantId : null);
        setLivePrices((prev) => ({ ...prev, [id]: newPrice }));
        message ??= s("price_changed", { name: line.name, price: formatPrice(newPrice, locale) });
      } else if (line === gift) {
        return s("gift_unavailable");
      } else {
        setEndedExtras((prev) => [...prev, line.id]);
        message ??= s("extra_ended", { name: line.name });
      }
    }
    return message;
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
    const lines = [
      { product_id: item.id, variant_id: item.variantId, name: item.name, variant_name: item.variantName, price: item.price, quantity: 1 },
      ...(extra ? [{ product_id: extra.id, variant_id: null, name: extra.name, variant_name: null, price: extra.price, quantity: 1 }] : []),
    ];
    const message = normalizeGiftMessage(form.message);
    const order = {
      tenant_id: tenantId,
      customer_name: form.from.trim(),
      phone,
      governorate_code: form.governorate,
      city: governorateLabel(form.governorate, locale),
      address_details: form.address.trim(),
      payment_method: "cod",
      items: lines,
      ...(when ? { delivery: { date: when.date, window_id: when.window_id } } : {}),
      gift: {
        message,
        anonymous: form.anonymous,
        surprise: form.surprise,
        recipient_name: form.to.trim(),
        recipient_phone: toPhone,
        payer: form.payer,
      },
    };
    const orderKey = orderKeyFor(keyRef.current, JSON.stringify(order));
    keyRef.current = orderKey;
    const body = JSON.stringify({
      ...order,
      subtotal,
      // The total on the sheet: a gift that costs more is not placed.
      shown_total: total,
      locale,
      idempotency_key: orderKey.key,
      event_id: orderKey.eventId,
      ...offersShown(offers, lines, shipping, form.governorate),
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
      const refusal = readOrderRefusal(outcome.data);
      // An offer this page counted no longer holds: the page takes the prices
      // that hold now, and the next tap is a fresh order at that total.
      if (offersChanged(outcome.data)) keyRef.current = null;
      setStatus("error");
      if (refusal.totalChanged) setAgreed(refusal.totalChanged, form.governorate);
      setError(adoptCorrections(refusal.issues, item, extra) ?? refusalMessage(refusal, locale) ?? s("failed"));
      return;
    }
    const data = readPlacedOrder(outcome.data);
    if (data.duplicate !== true) {
      trackPixel("Purchase", pixelContentsFromItems(lines), orderKey.eventId);
    }
    keyRef.current = null;
    setStatus("idle");
    setForm((f) => ({ ...f, message }));
    setPlaced({ orderNumber: data.orderNumber ?? "", duplicate: data.duplicate === true, when: when ? whenText(when, locale, true) : "" });
  };

  const busy = status === "sending" || status === "checking";
  const titles: Record<Step, GiftStringKey> = { 0: "card_title", 1: "who_title", 2: "you_title" };
  const bigButton = cn(
    "h-[58px] w-full rounded-full font-bk-display text-[19px] font-semibold disabled:opacity-60",
    PRESSABLE,
  );
  const primary = { background: "var(--bk-primary, #6f4aa8)", color: "var(--bk-on-primary, #fff)" };

  // The size or colour picked says what is being sent; else the merchant's line.
  const itemLine = item ? item.variantName ?? item.line : "";
  const pickedRow = item && (
    <div data-gift-picked className={cn("mb-3 flex items-center gap-3 rounded-[22px] bg-bk-surface-alt p-2 pe-3.5", rtl && "[direction:rtl]")}>
      <span className="relative size-[58px] flex-none">
        {item.image && <Image src={item.image} alt="" fill sizes="58px" unoptimized={!isOptimizableImageHost(item.image)} className="object-contain" />}
      </span>
      <p className={cn("min-w-0 flex-1 font-bk-body text-[15px] font-semibold leading-normal", align)}>
        <span data-i18n-field className="block">{item.name}</span>
        {itemLine && <span data-i18n-field className="block text-xs font-normal text-bk-ink-soft">{itemLine}</span>}
      </p>
      <Price amount={item.price} locale={locale} />
    </div>
  );

  const body = !item ? null : placed ? (
    <div data-gift-done className="px-1.5 pb-2.5 pt-3 text-center">
      <Envelope message={form.message || s("to", { name: form.to.trim() })} />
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
          className={cn("-mx-[18px] mb-2.5 flex gap-1.5 overflow-x-auto px-[18px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", rtl && "[direction:rtl]")}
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
      {pickedRow}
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
          // The list's own arrow is drawn away; this one sits at the end of
          // the reading line, so the field still reads as a choice.
          <span className="relative block">
            <select
              id={id}
              value={form.governorate}
              onChange={(e) => set("governorate", isGovernorate(e.target.value) ? e.target.value : "")}
              className={cn(INPUT, "appearance-none", align, rtl ? "pl-11" : "pr-11")}
            >
              <option value="">{s("choose_governorate")}</option>
              {IRAQ_GOVERNORATES.map((g) => (
                <option key={g.code} value={g.code}>
                  {governorateLabel(g.code, locale)}
                </option>
              ))}
            </select>
            <Icon d={CHEVRON} className={cn("pointer-events-none absolute top-1/2 size-[18px] -translate-y-1/2 text-bk-ink-soft", rtl ? "left-4" : "right-4")} />
          </span>
        )}
      </Field>
      <Field label={s("address")} locale={locale}>
        {(id) => (
          <input id={id} dir={rtl ? "rtl" : "ltr"} autoComplete="off" placeholder={s("address_hint")} value={form.address} onChange={(e) => set("address", e.target.value)} className={INPUT} />
        )}
      </Field>
      {needsWhen && options && (
        <div className="mb-2">
          <p id={whenId} className={cn("mx-1 mb-1.5 mt-3 font-bk-body text-[12.5px] font-semibold", align)}>
            {s("when")}
          </p>
          <DeliveryChips tenantId={tenantId} options={options} selected={when} locale={locale} labelledBy={whenId} invalid={error === s("need_when")} />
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
          <p className={cn("mx-1 mb-1.5 mt-3 font-bk-body text-[12.5px] font-semibold", align)}>{s("how_pay")}</p>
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
                  className={cn("flex items-center gap-3 rounded-[18px] px-3.5 py-3 font-bk-body transition-shadow duration-300 motion-reduce:transition-none", rtl ? "text-right [direction:rtl]" : "text-left")}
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
            className={cn("mt-3 flex w-full items-center gap-3 rounded-[20px] p-2 pe-3.5 font-bk-body", rtl ? "text-right [direction:rtl]" : "text-left")}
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
      <div data-gift-summary className={cn("my-3 grid gap-[7px] rounded-[20px] bg-bk-surface-alt px-4 py-3.5 font-bk-body text-sm", rtl && "[direction:rtl]")}>
        {[
          { label: item.variantName ? `${item.name} · ${item.variantName}` : item.name, value: <Price amount={item.price} locale={locale} /> },
          ...(extra ? [{ label: extra.name, value: <Price amount={extra.price} locale={locale} /> }] : []),
          // The checkout's own rule: free over the store's threshold, said as «مجاني», never «0 د.ع».
          ...(offerOff > 0 ? [{ label: s("offer"), value: <span dir="ltr" className="whitespace-nowrap [unicode-bidi:isolate]">−<Price amount={offerOff} locale={locale} /></span> }] : []),
          { label: s("delivery"), value: fee === 0 ? <b data-gift-free className="font-bold">{s("delivery_free")}</b> : <Price amount={fee} locale={locale} /> },
          ...(whenLabel ? [{ label: s("arrives"), value: <span data-i18n-field>{whenLabel}</span> }] : []),
        ].map((row, i) => (
          <div key={i} className="flex items-baseline justify-between gap-2.5">
            <span data-i18n-field className="min-w-0">{row.label}</span>
            {row.value}
          </div>
        ))}
        <div
          className="mt-[3px] flex items-baseline justify-between gap-2.5 border-t-[1.5px] border-dashed pt-2.5 text-[15px] font-semibold"
          style={{ borderColor: "var(--bk-divider, #d6c8e0)" }}
        >
          <span>{s("total")}</span>
          <Price amount={total} locale={locale} className="text-[22px]" />
        </div>
      </div>
      <button type="button" onClick={() => void send()} disabled={busy} data-gift-send className={bigButton} style={primary}>
        {status === "checking" ? s("checking") : busy ? s("sending") : s("send")}
      </button>
      <p className={cn("mt-3 flex items-start gap-2 font-bk-body text-[12.5px] leading-relaxed text-bk-ink-soft", rtl && "text-right [direction:rtl]")}>
        <Icon d={SHIELD} className="mt-0.5 size-[17px] text-bk-success" />
        <span data-i18n-field>{form.payer === "sender" ? s("calm_sender") : s("calm_recipient")}</span>
      </p>
    </div>
  );

  // The teaser's button: to the occasion picker's gifts when the page has
  // it, else straight into the sheet for the first gift that can be sent.
  // With neither, there is no button (one that does nothing is worse).
  const firstSendable = items.find((i) => !i.soldOut && !i.soldByVariant) ?? null;
  const canStart = items.length > 0 && (occasionOnPage || firstSendable !== null);
  const openFirst = () => {
    const target = occasionOnPage ? document.getElementById("occasion") : null;
    if (target) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
      return;
    }
    if (firstSendable) openFlow(firstSendable.id);
  };

  // Product page: the gift's own button. A product sold in sizes or
  // colours waits for the shopper's pick: the tap then points at the
  // page's picker (or the list under the button when the page has none)
  // and says why, rather than a button that silently does nothing.
  const productItem = mode === "product" ? items[0] : undefined;
  const inlineChoice = chosen.soldByVariant && !chosen.pickerMounted && !pickerOnPage;
  const showAsk = askVariant && chosen.needsVariant;
  const ctaSoldOut = !productItem
    ? false
    : chosen.soldByVariant
      ? chosen.soldOut || (chosen.variant !== null && variantSource !== null && stockLeftFor(variantSource, chosen.variant) <= 0)
      : productItem.soldOut;
  const give = () => {
    if (!productItem) return;
    if (chosen.needsVariant) {
      setAskVariant(true);
      if (inlineChoice) document.getElementById(optionId)?.focus();
      else focusVariantPicker(productItem.id);
      return;
    }
    setAskVariant(false);
    openFlow(productItem.id);
  };

  return (
    <>
      <style href="bk-gift-flow" precedence="bk-sections">
        {CSS}
      </style>
      {mode === "teaser" ? (
        teaser.heading || teaser.body ? (
          // The product page's column on a wide screen, so the card and the
          // steps under it share one edge.
          <section data-gift-teaser className="px-[18px] pt-9">
            <div
              className="relative mx-auto min-h-[170px] max-w-xl overflow-hidden px-5 py-[22px] md:min-h-[190px] md:px-7 md:py-7"
              style={{ background: "var(--bk-primary, #6f4aa8)", color: "var(--bk-on-primary, #fff)", borderRadius: 34 }}
            >
              <div className={cn("relative z-[1] flex flex-col", rtl ? "items-end text-right" : "items-start text-left")}>
                {teaser.heading && <h3 className="font-bk-display text-2xl font-bold leading-normal">{teaser.heading}</h3>}
                {teaser.body && <p className="mt-1 max-w-[190px] font-bk-body text-[13.5px] leading-loose opacity-90 md:max-w-[250px]">{teaser.body}</p>}
                {canStart && (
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
                  className={cn(
                    "absolute -bottom-[26px] h-[104px] w-[136px] rotate-[-9deg] bg-bk-surface px-3 py-3.5 font-bk-display text-sm leading-relaxed text-bk-ink md:h-[124px] md:w-[168px] md:text-base",
                    rtl ? "-left-4 md:left-8" : "-right-4 md:right-8",
                  )}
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
        // The product page's column: the button lines up with the photo,
        // the name and the price above it.
        <div data-gift-cta className="px-4 py-bk-sm">
          <div className="mx-auto max-w-xl">
            {inlineChoice && (
              <div className="mb-bk-sm" {...variantPickerAnchor(productItem.id)}>
                <VariantSelect
                  id={optionId}
                  variants={chosen.variants}
                  value={chosen.variant?.id ?? null}
                  onChange={chosen.select}
                  locale={locale}
                  basePrice={productItem.price}
                  invalid={showAsk}
                />
              </div>
            )}
            <button
              type="button"
              disabled={ctaSoldOut}
              onClick={give}
              aria-describedby={showAsk ? `${optionId}-ask` : undefined}
              className={cn(
                "flex h-[58px] w-full items-center justify-center gap-2 rounded-full font-bk-display text-[19px] font-semibold disabled:opacity-60",
                rtl && "[direction:rtl]",
                PRESSABLE,
              )}
              style={primary}
            >
              <Icon d={HEART} className="size-5" />
              {ctaSoldOut ? s("sold_out") : s("give_name", { name: productItem.name })}
            </button>
            {showAsk && (
              <p id={`${optionId}-ask`} role="alert" data-gift-ask className={cn("mx-1 mt-2 font-bk-body text-[12.5px] font-semibold text-bk-danger", align)}>
                {s("choose_first")}
              </p>
            )}
          </div>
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
