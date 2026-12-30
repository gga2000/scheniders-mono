"use client";

// =====================================================================
// The tracking page in a look's dress (looks/order-pages)
// =====================================================================
// A poster and the shopper's own parcel in the look's room. Before a search
// the poster is the page's heading, and the order number is printed on the
// parcel as they type it; after one it says where the order is, in the
// shop's own words, over the same parcel. What the tracker asks, knows and
// refreshes stays in order_tracker.client.tsx: this file only draws it.
// =====================================================================

import { Fragment, useEffect, useRef, type CSSProperties, type FormEventHandler, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { TIMELINE_STAGES, formatIraqiPhoneDisplay, type LocaleCode, type ResolvedNarrative } from "@scheniders/shared";
import type { PromiseSettings } from "@scheniders/shared/service-promises";
import { EarlyForm } from "./helpers/early-form-element";
import { Poster } from "./helpers/fit";
import { Parcel } from "./helpers/parcel";
import { MaterialIcon, WhatsAppIcon } from "./helpers/primitives";
import { readsRtl } from "./helpers/reading";
import { RoadNotice } from "./helpers/road-notice";
import { SOFT_PRIMARY, SoftPrimaryBody, dressAs } from "./helpers/soft-commerce";
import { clockText } from "./helpers/store-date";
import { StoreLink } from "./helpers/store-context";
import { useSay } from "./helpers/voice";
import { STAGE_ICON, STAGE_STRINGS, TRACKER_STRINGS } from "./order_tracker.strings";
import { OpenOrderPage } from "./order_tracker_open_page.client";
import type { LookupError } from "./order_tracker.client";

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
  phoneRef: Ref<HTMLInputElement>;
  typePhone: (value: string) => void;
  orderNumber: string;
  typeNumber: (value: string) => void;
  /** The order number is folded until asked for: the phone is enough. */
  numberOpen: boolean;
  openNumber: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  loading: boolean;
  error: { kind: LookupError; text: string } | null;
  errorId: string;
  searchPhoneAlone: () => void;
  /** The shop's WhatsApp, for a search that found nothing. */
  whatsapp: string | null;
}

interface Found {
  /** Null for an order found by the phone alone: it goes by its day. */
  number: string | null;
  day: string | null;
  /** Who it is for and where, or how many pieces are in it. */
  beside: string[];
  governorate: string | undefined;
  narrative: ResolvedNarrative;
  /** Where the step's own button leads; null when it leads nowhere. */
  href: string | null;
  /** The order waits for the shopper, and that button is how they answer. */
  asks: boolean;
  /** Opens the order's own page, for a shopper who gave both numbers. */
  letIn: (() => Promise<string | null>) | null;
  steps: { reached: number; current: boolean } | null;
  road: PromiseSettings | undefined;
  choices: OrderChoice[];
  /** The phone may have older orders than those listed. */
  mayHaveMore: boolean;
  pick: (key: string) => void;
  updatedAt: number | null;
  live: boolean;
  /** The phone number asked for, and back to the form to change it. */
  phone: string;
  change: () => void;
}

/** A mark at the end of a title is a sign beside it: the poster would set it
 *  as large as a word. */
const posterWords = (title: string) => title.replace(/[\s✓✔]+$/, "");

/** For a look that gives words a size by their number, on a thing of its own. */
const letters = (text: string) => ({ "--letters": text.length }) as CSSProperties;

/** The steps that lie behind the order. The one it is at now is its title. */
const stepsDone = (steps: Found["steps"] | undefined) => (steps ? steps.reached + (steps.current ? 0 : 1) : 0);

export function DressedTracker({
  locale,
  heading,
  titleRef,
  ask,
  found,
  linked,
  announcement,
  scene,
  titleShape,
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
  /** What a look puts around the parcel. */
  scene?: ReactNode;
  /** What it prints the title on: so many times as wide as high. */
  titleShape?: number;
}) {
  const number = found ? (found.number ?? "") : ask.orderNumber.trim();
  return (
    <section {...dressAs("track", locale)}>
      <div style={{ "--done": stepsDone(found?.steps) } as CSSProperties}>
        <div data-order-stage="">
          <h1 ref={titleRef} tabIndex={-1} data-i18n-field={found ? undefined : "heading_i18n"} className="font-bk-display">
            <Poster text={found ? posterWords(found.narrative.title) : heading} perLine={11} shape={titleShape} />
          </h1>
          <div data-order-parcel="">
            <Parcel orderNumber={number} typed={number !== linked} />
          </div>
          {scene}
        </div>
        {found ? <Answer {...found} locale={locale} /> : <Question {...ask} locale={locale} />}
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
      </div>
    </section>
  );
}

function Question({
  phone,
  phoneRef,
  typePhone,
  orderNumber,
  typeNumber,
  numberOpen,
  openNumber,
  onSubmit,
  loading,
  error,
  errorId,
  searchPhoneAlone,
  whatsapp,
  locale,
}: Asking & { locale: LocaleCode }) {
  const say = useSay(locale);
  const numberRef = useRef<HTMLInputElement>(null);
  const addNumber = () => {
    flushSync(openNumber);
    numberRef.current?.focus();
  };
  const wrongPhone = error?.kind === "invalid";
  const complaint = error && (
    <p id={errorId} role="alert" className="text-bk-danger" style={letters(error.text)}>
      {error.text}
    </p>
  );
  return (
    <EarlyForm onSubmit={onSubmit} noValidate>
      {/* What the search answered stands where the page asks for the number. */}
      {complaint && !wrongPhone ? complaint : <p style={letters(say(TRACKER_STRINGS.ask))}>{say(TRACKER_STRINGS.ask)}</p>}
      {error?.kind === "pair" && (
        <button type="button" data-track-alone="" onClick={searchPhoneAlone}>
          {say(TRACKER_STRINGS.phoneAlone)}
        </button>
      )}
      <label className="block">
        <span>{say(TRACKER_STRINGS.phone)}</span>
        <input
          ref={phoneRef}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder="0770 000 0000"
          value={phone}
          onChange={(e) => typePhone(e.target.value)}
          className="w-full"
          required
          aria-invalid={wrongPhone || undefined}
          aria-describedby={error ? errorId : undefined}
        />
        {wrongPhone && complaint}
      </label>
      {numberOpen ? (
        <label className="block">
          <span>
            {say(TRACKER_STRINGS.orderNumber)} <span>({say(TRACKER_STRINGS.optional)})</span>
          </span>
          <input
            ref={numberRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            value={orderNumber}
            onChange={(e) => typeNumber(e.target.value)}
            className="w-full"
          />
        </label>
      ) : (
        <button type="button" data-track-add="" onClick={addNumber}>
          {say(TRACKER_STRINGS.addNumber)}
          <MaterialIcon name="add" />
        </button>
      )}
      <div data-track-bar="">
        {/* Stays focusable while pending so focus isn't dropped mid-submit. */}
        <button type="submit" aria-busy={loading || undefined} aria-disabled={loading || undefined} className={SOFT_PRIMARY}>
          <SoftPrimaryBody label={say(loading ? TRACKER_STRINGS.searching : TRACKER_STRINGS.find)} rtl={readsRtl(locale)} busy={loading} />
        </button>
        {/* A search that found nothing still leads to a person. */}
        {error && !wrongPhone && whatsapp && (
          <StepLink href={whatsapp} side>
            <WhatsAppIcon shadow={false} />
            {say(TRACKER_STRINGS.askUs)}
          </StepLink>
        )}
      </div>
    </EarlyForm>
  );
}

function Answer({
  number,
  day,
  beside,
  governorate,
  narrative,
  href,
  asks,
  letIn,
  steps,
  road,
  choices,
  mayHaveMore,
  pick,
  updatedAt,
  live,
  phone,
  change,
  locale,
}: Found & { locale: LocaleCode }) {
  const say = useSay(locale);
  const rtl = readsRtl(locale);
  const cta = narrative.cta && href ? { ...narrative.cta, href } : null;
  // Reaching the shop comes first only when it waits on the shopper. While the
  // order moves by itself, it stands beside the order's own page, or alone and
  // quiet for a shopper who gave their phone number only.
  const reach = cta?.kind === "whatsapp" || cta?.kind === "phone" ? cta.kind : null;
  const loud = asks || reach === null;
  const leads = cta !== null && (loud || letIn === null);
  const mark = reach === "whatsapp" ? <WhatsAppIcon shadow={false} className="h-7 w-7" /> : reach === "phone" ? <MaterialIcon name="call" /> : undefined;
  const listed = choices.length > 1;
  const named = number ? (
    <code className="select-all font-bk-display tabular-nums">{number}</code>
  ) : (
    day && !listed && <strong className="font-bk-display tabular-nums">{day}</strong>
  );
  return (
    <>
      {listed && <Orders label={say(TRACKER_STRINGS.yourOrders)} choices={choices} pick={pick} />}
      <div data-track-says="" data-stage={narrative.stage}>
        <p>{narrative.body}</p>
        {narrative.next && <p>{narrative.next}</p>}
        {leads && letIn && <OpenOrderPage locale={locale} letIn={letIn} />}
      </div>
      {narrative.timeline_index >= 0 && narrative.stage !== "delivered" && <RoadNotice settings={road} governorate={governorate} locale={locale} ordered />}
      {steps && (
        <ol data-track-steps="" aria-label={say(TRACKER_STRINGS.progress)}>
          {TIMELINE_STAGES.map((step, i) => {
            const reached = i <= steps.reached;
            const current = steps.current && i === steps.reached;
            return (
              <li key={step} data-reached={reached || undefined} aria-current={current ? "step" : undefined}>
                <span>{say(STAGE_STRINGS[step])}</span>
                {reached && <MaterialIcon name={current ? STAGE_ICON[step] : "check"} />}
              </li>
            );
          })}
        </ol>
      )}
      {named && (
        <div data-order-number="">
          <span>{say(number ? TRACKER_STRINGS.order : TRACKER_STRINGS.placedOn)}</span>
          {named}
          {beside.length > 0 && (
            <p>
              {beside.map((part, i) => (
                <Fragment key={part}>
                  {i > 0 && (rtl ? "، " : ", ")}
                  <bdi>{part}</bdi>
                </Fragment>
              ))}
            </p>
          )}
        </div>
      )}
      {updatedAt !== null && (
        <p data-tracker-live={live ? "on" : "off"}>
          {live && <span>{say(TRACKER_STRINGS.live)}</span>}
          <span>{say(TRACKER_STRINGS.updated).replace("{time}", `\u2068${clockText(new Date(updatedAt), locale)}\u2069`)}</span>
        </p>
      )}
      <div data-track-for="">
        <p>
          {say(TRACKER_STRINGS.resultsFor)} <bdi className="tabular-nums">{formatIraqiPhoneDisplay(phone)}</bdi>
        </p>
        <button type="button" onClick={change}>
          {say(TRACKER_STRINGS.change)}
        </button>
        {mayHaveMore && <p>{say(TRACKER_STRINGS.lastFive)}</p>}
      </div>
      {(cta || letIn) && (
        <div data-track-bar="" data-quiet={leads && !loud ? "" : undefined}>
          {leads ? (
            <StepLink href={cta.href} className={SOFT_PRIMARY}>
              <SoftPrimaryBody label={cta.label} rtl={rtl} mark={mark} />
            </StepLink>
          ) : (
            letIn && <OpenOrderPage locale={locale} letIn={letIn} />
          )}
          {!leads && cta && (
            <StepLink href={cta.href} side>
              {mark}
              {cta.label}
            </StepLink>
          )}
        </div>
      )}
    </>
  );
}

/** The phone's latest orders. On a phone they stand in a row wider than the
 *  screen, so the one that is shown is brought into view. */
function Orders({ label, choices, pick }: { label: string; choices: OrderChoice[]; pick: (key: string) => void }) {
  const shownRef = useRef<HTMLButtonElement>(null);
  const shown = choices.find((order) => order.current)?.key;
  useEffect(() => {
    // In a block: newer browsers answer with a promise, which React would call
    // as the effect's clean-up.
    shownRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [shown]);
  return (
    <div data-track-orders="" role="group" aria-label={label}>
      {choices.map(({ key, title, day, pieces, current }) => (
        <button key={key} ref={current ? shownRef : undefined} type="button" aria-pressed={current} onClick={() => pick(key)}>
          <span>{title}</span>
          <span>
            <bdi>{day}</bdi> <bdi>{pieces}</bdi>
          </span>
        </button>
      ))}
    </div>
  );
}

/** To the shop's WhatsApp or phone, or on in the store. */
function StepLink({ href, className, side, children }: { href: string; className?: string; side?: boolean; children: ReactNode }) {
  if (href.startsWith("/")) {
    return (
      <StoreLink href={href} className={className}>
        {children}
      </StoreLink>
    );
  }
  return (
    <a
      href={href}
      className={className}
      data-side={side ? "" : undefined}
      {...(href.startsWith("tel:") ? {} : { target: "_blank", rel: "noopener noreferrer" })}
    >
      {children}
    </a>
  );
}
