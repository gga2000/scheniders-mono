// =====================================================================
// The tracking page in a look's dress (looks/order-pages)
// =====================================================================
// A poster and the shopper's own parcel in the look's room. Before a search
// the poster is the page's heading, and the order number is printed on the
// parcel as they type it; after one it says where the order is, in the
// shop's own words, over the same parcel. What the tracker asks, knows and
// refreshes stays in order_tracker.client.tsx: this file only draws it.
// =====================================================================

import type { FormEventHandler, ReactNode, Ref } from "react";
import {
  TIMELINE_STAGES,
  governorateLabel,
  resolveI18n,
  type I18nString,
  type LocaleCode,
  type ResolvedNarrative,
} from "@scheniders/shared";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import { Poster } from "./helpers/fit";
import { Parcel } from "./helpers/parcel";
import { MaterialIcon, WhatsAppIcon } from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { RoadNotice } from "./helpers/road-notice";
import { SOFT_PRIMARY, SoftPrimaryBody, dressAs } from "./helpers/soft-commerce";
import { StoreLink } from "./helpers/store-context";
import { STAGE_LABEL, TRACKER_STRINGS, clockTime } from "./order_tracker.strings";
import { OpenOrderPage } from "./order_tracker_open_page.client";
import type { OrderResult, TrackerTone } from "./order_tracker.client";

/** One of the phone's orders, to pick from. */
export interface OrderChoice {
  key: string;
  title: string;
  day: string;
  pieces: string;
  current: boolean;
}

interface Asking {
  phone: string;
  setPhone: (value: string) => void;
  orderNumber: string;
  setOrderNumber: (value: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  loading: boolean;
  /** What went wrong, and whether it is the phone number itself. */
  error: { text: string; phone: boolean } | null;
  errorId: string;
}

interface Found {
  order: OrderResult;
  narrative: ResolvedNarrative;
  tone: TrackerTone;
  /** Where the step's own button leads; null when it leads nowhere. */
  href: string | null;
  choices: OrderChoice[];
  pick: (key: string) => void;
  showSteps: boolean;
  road: PromiseSettings;
  /** Opens the order's own page, for a shopper who gave both numbers. */
  letIn: (() => Promise<string | null>) | null;
  updatedAt: number | null;
  live: boolean;
  again: () => void;
}

/** A mark at the end of a title is a sign beside it: the poster would set it
 *  as large as a word. */
const posterWords = (title: string) => title.replace(/[\s✓✔]+$/, "");

export function DressedTracker({
  locale,
  heading,
  titleRef,
  ask,
  found,
  linked,
  announcement,
}: {
  locale: LocaleCode;
  heading: string;
  /** Takes the focus when the answer replaces the form. */
  titleRef: Ref<HTMLHeadingElement>;
  ask: Asking;
  found: Found | null;
  /** The order number the page was opened with. */
  linked: string;
  announcement: string;
}) {
  const number = found ? found.order.order_number : ask.orderNumber.trim();
  return (
    <section {...dressAs("track", locale)}>
      <div>
        <div data-order-stage="">
          <h1 ref={titleRef} tabIndex={-1} data-i18n-field={found ? undefined : "heading_i18n"} className="font-bk-display">
            <Poster text={found ? posterWords(found.narrative.title) : heading} perLine={11} />
          </h1>
          <div data-order-parcel="">
            <Parcel orderNumber={number} typed={number !== linked} />
          </div>
        </div>
        {found ? <Answer {...found} locale={locale} /> : <Question {...ask} locale={locale} />}
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
      </div>
    </section>
  );
}

function Question({ phone, setPhone, orderNumber, setOrderNumber, onSubmit, loading, error, errorId, locale }: Asking & { locale: LocaleCode }) {
  const say = (words: I18nString) => resolveI18n(words, locale);
  const complaint = error && (
    <p id={errorId} role="alert" className="text-bk-danger">
      {error.text}
    </p>
  );
  return (
    <form onSubmit={onSubmit} noValidate>
      {/* What the search answered stands where the page asks for the number. */}
      {complaint && !error?.phone ? complaint : <p>{say(TRACKER_STRINGS.ask)}</p>}
      <label className="block">
        <span>{say(TRACKER_STRINGS.phone)}</span>
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder="0770 000 0000"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full"
          required
          aria-invalid={error?.phone || undefined}
          aria-describedby={error ? errorId : undefined}
        />
        {error?.phone && complaint}
      </label>
      <label className="block">
        <span>
          {say(TRACKER_STRINGS.orderNumber)} <span>({say(TRACKER_STRINGS.optional)})</span>
        </span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          dir="ltr"
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          className="w-full"
        />
      </label>
      <div data-track-bar="">
        {/* Stays focusable while pending so focus isn't dropped mid-submit. */}
        <button type="submit" aria-busy={loading || undefined} aria-disabled={loading || undefined} className={SOFT_PRIMARY}>
          <SoftPrimaryBody label={say(loading ? TRACKER_STRINGS.searching : TRACKER_STRINGS.find)} rtl={readsRtl(locale)} busy={loading} />
        </button>
      </div>
    </form>
  );
}

function Answer({ order, narrative, tone, href, choices, pick, showSteps, road, letIn, updatedAt, live, again, locale }: Found & { locale: LocaleCode }) {
  const say = (words: I18nString) => resolveI18n(words, locale);
  const rtl = readsRtl(locale);
  const cta = narrative.cta && href ? { ...narrative.cta, href } : null;
  // Reaching the shop comes first only when it waits on the shopper. While the
  // order moves by itself, it stands beside the order's own page, or alone and
  // quiet for a shopper who gave their phone number only.
  const reach = cta?.kind === "whatsapp" || cta?.kind === "phone" ? cta.kind : null;
  const asked = tone === "attention" || reach === null;
  const leads = cta !== null && (asked || letIn === null);
  const onPath = narrative.timeline_index >= 0;
  return (
    <>
      {choices.length > 1 && (
        <div data-track-orders="" role="group" aria-label={say(TRACKER_STRINGS.yourOrders)}>
          {choices.map(({ key, title, day, pieces, current }) => (
            <button key={key} type="button" aria-pressed={current} onClick={() => pick(key)}>
              <span>{title}</span>
              <span>
                <bdi>{day}</bdi> <bdi>{pieces}</bdi>
              </span>
            </button>
          ))}
        </div>
      )}
      <div data-track-says="" data-stage={narrative.stage}>
        <p>{narrative.body}</p>
        {narrative.next && <p>{narrative.next}</p>}
        {leads && letIn && <OpenOrderPage locale={locale} letIn={letIn} />}
      </div>
      {onPath && narrative.stage !== "delivered" && <RoadNotice settings={road} governorate={order.governorate} locale={locale} ordered />}
      {showSteps && onPath && (
        <ol data-track-steps="" aria-label={say(TRACKER_STRINGS.progress)}>
          {TIMELINE_STAGES.map((step, i) => (
            <li key={step} data-reached={i <= narrative.timeline_index || undefined} aria-current={i === narrative.timeline_index ? "step" : undefined}>
              <span>{say(STAGE_LABEL[step])}</span>
              {i <= narrative.timeline_index && <MaterialIcon name={i === narrative.timeline_index ? STAGE_LABEL[step].icon : "check"} />}
            </li>
          ))}
        </ol>
      )}
      <div data-order-number="">
        <span>{say(TRACKER_STRINGS.order)}</span>
        <code className="select-all font-bk-display tabular-nums">{order.order_number}</code>
        {order.customer_name && (
          <p>
            <bdi>{order.customer_name}</bdi>
            {order.governorate && `${rtl ? "،" : ","} ${governorateLabel(order.governorate, locale)}`}
          </p>
        )}
      </div>
      {updatedAt !== null && (
        <p data-tracker-live={live ? "on" : "off"}>
          {live && <span>{say(TRACKER_STRINGS.live)}</span>}
          <span>{say(TRACKER_STRINGS.updated).replace("{time}", `\u2068${clockTime(updatedAt, locale)}\u2069`)}</span>
        </p>
      )}
      <button type="button" data-track-again="" onClick={again}>
        {say(TRACKER_STRINGS.another)}
      </button>
      {(cta || letIn) && (
        <div data-track-bar="" data-quiet={leads && !asked ? "" : undefined}>
          {leads ? (
            <StepLink href={cta.href} className={SOFT_PRIMARY}>
              <SoftPrimaryBody label={cta.label} rtl={rtl} />
            </StepLink>
          ) : (
            letIn && <OpenOrderPage locale={locale} letIn={letIn} />
          )}
          {!leads && cta && (
            <StepLink href={cta.href} side>
              {reach === "whatsapp" ? <WhatsAppIcon shadow={false} /> : <MaterialIcon name="call" />}
              {cta.label}
            </StepLink>
          )}
        </div>
      )}
    </>
  );
}

/** The step's own button: to the shop's WhatsApp or phone, or on in the store. */
function StepLink({ href, className, side, children }: { href: string; className?: string; side?: boolean; children: ReactNode }) {
  if (href.startsWith("/")) {
    return (
      <StoreLink href={href} className={className}>
        {children}
      </StoreLink>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} data-side={side ? "" : undefined}>
      {children}
    </a>
  );
}
