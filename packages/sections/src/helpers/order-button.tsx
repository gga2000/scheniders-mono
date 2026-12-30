"use client";

// =====================================================================
// «اطلبها»: the one button of the short order pages
// =====================================================================
// A basket the team sent, a basket several people filled and the last order
// again all end in this button. It asks its page for the order, sends it
// (submit-order.ts: once more when nobody answered) and answers as every
// order button does (order-press.tsx). When none was placed it says why
// right above itself. An order that may have arrived is never called
// failed, and the shop's WhatsApp stands beside every no.
// =====================================================================

import { useState } from "react";
import { resolveI18n, type I18nString, type LocaleCode } from "@scheniders/shared";
import { ORDER_PRESS, useReadyOnReturn, type OrderPress } from "./order-press";
import { readOrderRefusal, refusalMessage } from "./order-submission";
import { WhatsAppIcon } from "./primitives";
import { readingRowClass, readsRtl } from "./reading";
import { SOFT_PRIMARY, SoftPrimaryBody } from "./soft-commerce";
import { postOrderWithResubmit, readPlacedOrder, type OrderPostOutcome, type PlacedOrder } from "./submit-order";
import { cn } from "./utils";
import { useSay, useVoice } from "./voice";

const BUTTON_STRINGS = {
  sending: { en: "Placing your order…", ar: "دا نأكد طلبك…", ku: "داواکارییەکەت پشتڕاست دەکرێتەوە…" },
  checking: { en: "Checking your order…", ar: "دا نتأكد من طلبك…", ku: "داواکارییەکەت دەپشکنین…" },
  placed: { en: "Order received!", ar: "طلبك وصلنا!", ku: "داواکارییەکەت گەیشت!" },
  number: { en: "Order number", ar: "رقم الطلب", ku: "ژمارەی داواکاری" },
  unconfirmed: {
    en: "We couldn't confirm that your order arrived. Send the same order on WhatsApp and we'll confirm it for you.",
    ar: "ما كدرنا نتأكد إذا طلبك وصلنا. دز نفس الطلب على واتساب ونثبّته إلك.",
    ku: "نەمانتوانی دڵنیا بین داواکارییەکەت گەیشتووە. هەمان داواکاری بە واتسئاپ بنێرە و بۆت تۆماری دەکەین.",
  },
  duplicate: {
    en: "We already have your order. No need to order again.",
    ar: "طلبك واصلنا، لا تطلبه مرة ثانية.",
    ku: "داواکارییەکەت گەیشتووە، دووبارە داوای مەکەرەوە.",
  },
  failed: {
    en: "We couldn't complete your order. Try again.",
    ar: "ما كدرنا نكمّل طلبك. جرّب مرة ثانية.",
    ku: "نەمانتوانی داواکارییەکەت تەواو بکەین. دووبارە هەوڵ بدەرەوە.",
  },
  whatsapp: { en: "Send the same order on WhatsApp", ar: "دز نفس الطلب على واتساب", ku: "هەمان داواکاری بە واتسئاپ بنێرە" },
} satisfies Record<string, I18nString>;

export interface OrderTrouble {
  line: string;
  /** The order can go to the shop's WhatsApp instead. */
  whatsapp: boolean;
}

export function useOrderButton({ url, locale, order, placed, refused }: {
  url: string;
  locale: LocaleCode;
  /** The order to send, or null after showing the customer what to fix. */
  order: () => Promise<object | null>;
  /** It is placed: the page goes to the thank-you page, and the button says so till then. */
  placed: (order: PlacedOrder) => void;
  /** The page's own answer to a refusal: a line, null for no line at all, undefined for the usual words. */
  refused?: (status: number, data: unknown) => string | null | undefined;
}): { press: () => Promise<void>; answer: OrderPress | null; trouble: OrderTrouble | null } {
  const [answer, setAnswer] = useState<OrderPress | null>(null);
  const [trouble, setTrouble] = useState<OrderTrouble | null>(null);
  useReadyOnReturn(() => setAnswer(null));
  const voice = useVoice();
  const say = (key: keyof typeof BUTTON_STRINGS) => voice(resolveI18n(BUTTON_STRINGS[key], locale));

  function troubleOf(outcome: OrderPostOutcome): OrderTrouble | null {
    if (outcome.kind === "unconfirmed") return { line: say("unconfirmed"), whatsapp: true };
    if (outcome.ok) return { line: say("duplicate"), whatsapp: false };
    const own = refused?.(outcome.status, outcome.data);
    if (own !== undefined) return own === null ? null : { line: own, whatsapp: false };
    const why = refusalMessage(readOrderRefusal(outcome.data), locale);
    return { line: why === null ? say("failed") : voice(why), whatsapp: true };
  }

  return {
    answer,
    trouble,
    async press() {
      if (answer) return;
      setAnswer({ stage: "sending", says: say("sending") });
      setTrouble(null);
      const body = await order();
      const outcome =
        body &&
        (await postOrderWithResubmit(url, JSON.stringify(body), {
          onResubmit: () => setAnswer({ stage: "sending", says: say("checking") }),
        }));
      if (outcome?.kind === "answered" && outcome.ok) {
        const made = readPlacedOrder(outcome.data);
        if (!made.duplicate) {
          setAnswer({ stage: "placed", says: say("placed"), number: made.orderNumber ? { label: say("number"), value: made.orderNumber } : undefined });
          return placed(made);
        }
      }
      setAnswer(null);
      if (outcome) setTrouble(troubleOf(outcome));
    },
  };
}

/** The button of the form around it, with what `useOrderButton` has to say above it. */
export function OrderButton({ label, answer, busy = false, trouble, whatsappHref, locale }: {
  label: string;
  answer: OrderPress | null;
  /** The page is bringing what changed. */
  busy?: boolean;
  trouble: OrderTrouble | null;
  /** The shop's chat with this order written in it; null when the shop has none. */
  whatsappHref: string | null;
  locale: LocaleCode;
}) {
  const say = useSay(locale);
  return (
    <>
      {trouble ? (
        <div className="mb-3 flex flex-col items-center gap-1 text-center font-bk-body text-sm font-bold">
          <p role="alert" className="text-pretty text-bk-danger">{trouble.line}</p>
          {trouble.whatsapp && whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("-my-1.5 inline-flex min-h-11 items-center gap-1.5 px-2 text-bk-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus", readingRowClass(locale))}
            >
              <WhatsAppIcon shadow={false} className="h-5 w-5 text-bk-success-mark" />
              {say(BUTTON_STRINGS.whatsapp)}
            </a>
          ) : null}
        </div>
      ) : null}
      {/* On its way it keeps its colour: it answers, it is not off. */}
      <button
        type="submit"
        disabled={busy && !answer}
        aria-disabled={answer ? true : undefined}
        aria-busy={busy || answer?.stage === "sending" || undefined}
        className={cn(SOFT_PRIMARY, answer && ORDER_PRESS)}
      >
        <SoftPrimaryBody label={label} rtl={readsRtl(locale)} busy={busy} press={answer} />
      </button>
    </>
  );
}
