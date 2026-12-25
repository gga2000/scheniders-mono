"use client";

// Client half of `booking_bar`: the rising bar, the confirm sheet with its
// ticket, the booking request, and the three endings: booked (the ticket
// again, under a drawn ring), taken meanwhile (the next free times, one tap
// each), or no answer (a second tap asks about the same booking, never a
// second one).

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  baghdadDate,
  isValidIraqiMobile,
  normalizeIraqiMobile,
  type LocaleCode,
} from "@scheniders/shared";
import { bookingString } from "./helpers/booking-strings";
import type { BookingService } from "./helpers/booking-services";
import { bookingNow, useBooking, useBookingAvailability } from "./helpers/booking-store";
import { GLASS_STYLE, ICONS, Icon, PriceTag, TimeWords, dayMonth, dayWord, wordComma } from "./helpers/booking-ui";
import { formatPrice } from "./helpers/format";
import { readsRtl } from "./helpers/reading";
import { postOrderWithResubmit } from "./helpers/submit-order";
import { SCREEN_BAR_LAYER, cn } from "./helpers/utils";

interface TicketLine {
  name: string;
  minutes: number;
  price: number;
}

interface TicketData {
  date: string;
  start: number;
  minutes: number;
  staffName: string | null;
  lines: TicketLine[];
  total: number;
}

interface FreeTime {
  date: string;
  start: number;
}

type Phase =
  | { kind: "form" }
  | { kind: "taken"; next: FreeTime[] }
  | { kind: "done"; ticket: TicketData; name: string };

type Status = "idle" | "sending" | "checking" | "unconfirmed";

/** One key per booking being made, so a resend never books twice. */
function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function readError(d: unknown): string {
  return typeof d === "object" && d !== null && "error" in d && typeof d.error === "string" ? d.error : "";
}

function readNext(d: unknown): FreeTime[] {
  if (typeof d !== "object" || d === null || !("next" in d) || !Array.isArray(d.next)) return [];
  return d.next.filter(
    (t): t is FreeTime => typeof t === "object" && t !== null && typeof (t as FreeTime).date === "string" && typeof (t as FreeTime).start === "number",
  );
}

/** The booking the server made, read field by field. */
function readBooked(d: unknown): TicketData | null {
  if (typeof d !== "object" || d === null || !("booking" in d)) return null;
  const b = d.booking as Record<string, unknown> | null;
  if (!b || typeof b.date !== "string" || typeof b.start !== "number" || typeof b.minutes !== "number" || typeof b.total !== "number") return null;
  const lines = Array.isArray(b.items)
    ? b.items
        .filter((i): i is Record<string, unknown> => typeof i === "object" && i !== null)
        .map((i) => ({ name: String(i.name ?? ""), minutes: Number(i.minutes) || 0, price: Number(i.price) || 0 }))
    : [];
  return { date: b.date, start: b.start, minutes: b.minutes, staffName: typeof b.staff_name === "string" ? b.staff_name : null, lines, total: b.total };
}

function Ticket({ t, today, locale }: { t: TicketData; today: string; locale: LocaleCode }) {
  const rtl = readsRtl(locale);
  const align = rtl ? "text-right" : "text-left";
  return (
    <div data-booking-ticket className="relative overflow-hidden bg-bk-surface-alt" style={{ borderRadius: 26, boxShadow: "0 0 0 1.5px var(--bk-divider, #d7e4df)" }}>
      <div className={cn("px-[18px] pb-3.5 pt-4", align)} style={{ background: "var(--bk-primary, #0f766e)", color: "var(--bk-on-primary, #ffffff)" }}>
        <small data-i18n-field className="block font-bk-body text-xs opacity-85">
          {dayWord(t.date, today, locale)} <bdi dir="ltr">{dayMonth(t.date)}</bdi>
        </small>
        <b className="block font-bk-display text-2xl font-semibold leading-snug">
          <TimeWords start={t.start} end={t.start + t.minutes} locale={locale} />
        </b>
        <span data-i18n-field className="font-bk-body text-[13px] opacity-90">
          {t.staffName ? bookingString("with_name", locale, { name: t.staffName }) : bookingString("with_anyone", locale)}
        </span>
      </div>
      {/* The tear line, with a half circle cut from each side. */}
      <div aria-hidden className="relative mx-4 h-0 border-t-2 border-dashed" style={{ borderColor: "var(--bk-divider, #d7e4df)" }}>
        <i className="absolute -right-7 -top-3 size-[22px] rounded-full bg-bk-surface" />
        <i className="absolute -left-7 -top-3 size-[22px] rounded-full bg-bk-surface" />
      </div>
      <div className="grid gap-1.5 px-[18px] pb-3.5 pt-3 font-bk-body text-[13.5px] text-bk-ink">
        {t.lines.map((l, i) => (
          <div key={i} className={cn("flex items-baseline justify-between gap-2.5", rtl && "[direction:rtl]")}>
            <span data-i18n-field>
              {l.name} <small className="text-bk-ink-soft">({bookingString("minutes", locale, { n: l.minutes })})</small>
            </span>
            <PriceTag amount={l.price} locale={locale} />
          </div>
        ))}
        <div className={cn("mt-0.5 flex items-baseline justify-between gap-2.5 border-t-[1.5px] border-dashed pt-2 font-semibold", rtl && "[direction:rtl]")} style={{ borderColor: "var(--bk-divider, #d7e4df)" }}>
          <span data-i18n-field>{bookingString("pay_there", locale)}</span>
          <PriceTag amount={t.total} locale={locale} className="text-[19px]" />
        </div>
      </div>
    </div>
  );
}

function Sheet({ open, onClose, title, locale, step, children }: { open: boolean; onClose: () => void; title: string; locale: LocaleCode; step: string; children: ReactNode }) {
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
  // Each step of the sheet (the form, the taken times, the ticket) starts at its top.
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [step]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-booking-sheet
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain bg-bk-surface p-0 text-bk-ink backdrop:bg-[rgba(20,38,36,0.45)] [scrollbar-width:none] sm:mx-auto sm:max-w-md"
      style={{ borderRadius: "34px 34px 0 0" }}
    >
      <div className="px-[18px] pb-[22px]">
        {/* The grip, the title and the close button stay in view while the
            form scrolls under them. */}
        <div data-booking-sheet-head className="sticky top-0 z-10 -mx-[18px] bg-bk-surface px-[18px] pb-2.5 pt-2.5">
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded bg-bk-divider" />
          <div className={cn("flex items-center justify-between", rtl && "[direction:rtl]")}>
            <h2 id={titleId} data-i18n-field className="font-bk-display text-[22px] font-semibold leading-snug">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={bookingString("close", locale)}
              className="grid size-9 place-items-center rounded-full"
              style={{ background: "var(--bk-primary-soft, #e4f0eb)" }}
            >
              <Icon d={ICONS.close} className="size-[15px]" />
            </button>
          </div>
        </div>
        {children}
      </div>
    </dialog>
  );
}

const INPUT =
  "h-[52px] w-full rounded-2xl border-0 px-4 font-bk-body text-base font-medium text-bk-ink outline-none focus:bg-bk-surface-alt focus:shadow-[inset_0_0_0_2px_var(--bk-ink,#142624)]";

export function BookingBarClient({
  tenantId,
  services,
  showNotes,
  locale,
}: {
  tenantId: string;
  services: BookingService[];
  showNotes: boolean;
  locale: LocaleCode;
}) {
  useBookingAvailability(tenantId);
  const serviceIds = useBooking((s) => s.serviceIds);
  const choice = useBooking((s) => s.choice);
  const staff = useBooking((s) => s.staff);
  const date = useBooking((s) => s.date);
  const start = useBooking((s) => s.start);
  const pick = useBooking((s) => s.pick);
  const load = useBooking((s) => s.load);
  const focusTimes = useBooking((s) => s.focusTimes);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const keyRef = useRef<string | null>(null);
  const nameId = useId();
  const phoneId = useId();
  const notesId = useId();
  const rtl = readsRtl(locale);
  const align = rtl ? "text-right" : "text-left";

  // A different booking (time, services or person) gets its own key.
  useEffect(() => {
    keyRef.current = null;
  }, [date, start, choice, serviceIds]);

  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const minutes = chosen.reduce((n, s) => n + s.minutes, 0);
  const total = chosen.reduce((n, s) => n + s.price, 0);
  const today = baghdadDate(bookingNow());
  const staffName = choice === "any" ? null : (staff.find((s) => s.id === choice)?.name ?? null);
  const current: TicketData | null =
    chosen.length > 0 && date !== null && start !== null ? { date, start, minutes, staffName, lines: chosen, total } : null;
  const ready = current !== null;
  const busy = status === "sending" || status === "checking";

  const onBar = () => {
    if (chosen.length === 0) {
      document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (!ready) {
      focusTimes();
      return;
    }
    setPhase({ kind: "form" });
    setError("");
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    if (phase.kind === "done") {
      useBooking.setState({ serviceIds: [], start: null });
      setPhase({ kind: "form" });
    }
  };

  const confirm = async () => {
    if (!current || busy) return;
    if (name.trim().length < 2) {
      setError(bookingString("need_name", locale));
      document.getElementById(nameId)?.focus();
      return;
    }
    const mobile = normalizeIraqiMobile(phone);
    if (!mobile || !isValidIraqiMobile(mobile)) {
      setError(bookingString("bad_phone", locale));
      document.getElementById(phoneId)?.focus();
      return;
    }
    keyRef.current ??= newIdempotencyKey();
    const body = JSON.stringify({
      tenant_id: tenantId,
      service_ids: chosen.map((s) => s.id),
      staff: choice,
      date: current.date,
      start: current.start,
      customer_name: name.trim(),
      phone: mobile,
      // No reminder is sent yet, so none is asked for.
      reminder: false,
      ...(showNotes && notes.trim() ? { notes: notes.trim().slice(0, 500) } : {}),
      idempotency_key: keyRef.current,
    });
    setStatus("sending");
    setError("");
    const outcome = await postOrderWithResubmit("/api/booking", body, { onResubmit: () => setStatus("checking") });
    if (outcome.kind === "unconfirmed") {
      setStatus("unconfirmed");
      setError(bookingString("unconfirmed", locale));
      return;
    }
    setStatus("idle");
    if (outcome.ok) {
      const ticket = readBooked(outcome.data);
      keyRef.current = null;
      void load(tenantId, true);
      setPhase({
        kind: "done",
        name: name.trim(),
        ticket: ticket ?? current,
      });
      return;
    }
    if (outcome.status === 409) {
      void load(tenantId, true);
      setPhase({ kind: "taken", next: readNext(outcome.data) });
      return;
    }
    setError(readError(outcome.data) || bookingString("failed", locale));
  };

  const bigButton = "mt-3.5 h-[58px] w-full rounded-full font-bk-display text-lg font-semibold disabled:opacity-60";
  const primary = { background: "var(--bk-primary, #0f766e)", color: "var(--bk-on-primary, #ffffff)" };
  const ghost = { background: "var(--bk-primary-soft, #e4f0eb)", color: "var(--bk-primary-active, #0b5a54)" };

  let sheetBody: ReactNode = null;
  if (phase.kind === "done") {
    sheetBody = (
      <div data-booking-done className="py-1.5 text-center">
        <div aria-hidden className="relative mx-auto mb-3 mt-2.5 size-32">
          <svg viewBox="0 0 120 120" className="size-full -rotate-90">
            <circle cx="60" cy="60" r="52" fill="none" strokeWidth="8" style={{ stroke: "var(--bk-primary-soft, #e4f0eb)" }} />
            <circle data-booking-ring cx="60" cy="60" r="52" fill="none" strokeWidth="8" strokeLinecap="round" style={{ stroke: "var(--bk-primary, #0f766e)" }} />
          </svg>
          <b className="absolute inset-0 grid place-items-center text-bk-primary">
            <svg viewBox="0 0 24 24" className="size-[46px]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path data-booking-tick d={ICONS.check} />
            </svg>
          </b>
        </div>
        <h3 data-i18n-field className="font-bk-display text-2xl font-bold leading-snug">
          {bookingString("done_name", locale, { name: phase.name })}
        </h3>
        <p data-i18n-field className="mb-3.5 mt-1 font-bk-body text-sm leading-[1.9] text-bk-ink-soft">
          {bookingString("done_body", locale)}
        </p>
        <div data-booking-rise style={{ ["--bk-bk-d" as string]: "900ms" }}>
          <Ticket t={phase.ticket} today={today} locale={locale} />
        </div>
        <button type="button" onClick={close} className={bigButton} style={primary}>
          {bookingString("back_to_shop", locale)}
        </button>
      </div>
    );
  } else if (phase.kind === "taken") {
    sheetBody = (
      <div data-booking-taken>
        <p data-i18n-field className={cn("mb-3 font-bk-body text-sm leading-[1.9] text-bk-ink-soft", align)}>
          {phase.next.length > 0 ? bookingString("taken_body", locale) : bookingString("taken_none", locale)}
        </p>
        <div className={cn("grid grid-cols-2 gap-2", rtl && "[direction:rtl]")}>
          {phase.next.map((t) => (
            <button
              key={`${t.date}-${t.start}`}
              type="button"
              data-booking-next-time={`${t.date} ${t.start}`}
              onClick={() => {
                pick(t.date, t.start);
                setError("");
                setPhase({ kind: "form" });
              }}
              className="rounded-2xl px-3 py-2.5 font-bk-body text-sm font-semibold"
              style={ghost}
            >
              <span data-i18n-field className="block text-xs font-medium opacity-80">
                {dayWord(t.date, today, locale)}
              </span>
              <TimeWords start={t.start} locale={locale} />
            </button>
          ))}
        </div>
        <button type="button" onClick={close} className={bigButton} style={ghost}>
          {bookingString("pick_time", locale)}
        </button>
      </div>
    );
  } else if (current) {
    sheetBody = (
      <div data-booking-form>
        <Ticket t={current} today={today} locale={locale} />
        <label htmlFor={nameId} data-i18n-field className={cn("mx-1 mb-1 mt-2.5 block font-bk-body text-[12.5px] font-semibold", align)}>
          {bookingString("your_name", locale)}
        </label>
        <input
          id={nameId}
          dir={rtl ? "rtl" : "ltr"}
          autoComplete="name"
          value={name}
          placeholder={bookingString("name_hint", locale)}
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
          style={{ background: "var(--bk-primary-soft, #e4f0eb)" }}
        />
        <label htmlFor={phoneId} data-i18n-field className={cn("mx-1 mb-1 mt-2.5 block font-bk-body text-[12.5px] font-semibold", align)}>
          {bookingString("your_phone", locale)}
        </label>
        <input
          id={phoneId}
          dir="ltr"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          placeholder="07XX XXX XXXX"
          onChange={(e) => setPhone(e.target.value)}
          className={cn(INPUT, "tabular-nums", rtl ? "text-right" : "text-left")}
          style={{ background: "var(--bk-primary-soft, #e4f0eb)" }}
        />
        {showNotes && (
          <>
            <label htmlFor={notesId} data-i18n-field className={cn("mx-1 mb-1 mt-2.5 block font-bk-body text-[12.5px] font-semibold", align)}>
              {bookingString("notes", locale)}
            </label>
            <textarea
              id={notesId}
              dir={rtl ? "rtl" : "ltr"}
              value={notes}
              maxLength={500}
              onChange={(e) => setNotes(e.target.value)}
              className={cn(INPUT, "h-auto min-h-[76px] resize-none py-3 leading-relaxed")}
              style={{ background: "var(--bk-primary-soft, #e4f0eb)" }}
            />
          </>
        )}
        {error && (
          <p role="alert" data-i18n-field className={cn("mx-1 mt-2 font-bk-body text-[12.5px] font-semibold text-bk-danger", align)}>
            {error}
          </p>
        )}
        <button type="button" data-booking-confirm onClick={confirm} disabled={busy} className={bigButton} style={primary}>
          {status === "sending" ? bookingString("sending", locale) : status === "checking" ? bookingString("checking", locale) : bookingString("confirm", locale)}
        </button>
        <p className={cn("mt-3 flex items-start gap-2 font-bk-body text-[12.5px] leading-[1.7] text-bk-ink-soft", rtl && "[direction:rtl] text-right")}>
          <Icon d={ICONS.shield} className="mt-0.5 size-[17px] text-bk-success" />
          <span data-i18n-field>{bookingString("pay_calm", locale)}</span>
        </p>
      </div>
    );
  }

  const title =
    phase.kind === "done" ? bookingString("done_title", locale) : phase.kind === "taken" ? bookingString("taken_title", locale) : bookingString("confirm_title", locale);

  return (
    <>
      {/* Room under the page for the bar, so it never hides the footer. */}
      {chosen.length > 0 && <div aria-hidden className="h-24" />}
      <div
        data-booking-bar
        aria-hidden={chosen.length === 0}
        className={cn(
          "fixed inset-x-3 bottom-[max(14px,env(safe-area-inset-bottom,0px))] mx-auto flex max-w-xl items-center gap-2.5 p-2 transition-transform duration-500 motion-reduce:transition-none",
          SCREEN_BAR_LAYER,
          rtl ? "[direction:rtl] pr-4" : "pl-4",
          chosen.length > 0 ? "translate-y-0" : "pointer-events-none translate-y-[140%]",
        )}
        style={{ ...GLASS_STYLE, borderRadius: 30, transitionTimingFunction: "cubic-bezier(.22,.9,.24,1)" }}
      >
        <div className={cn("min-w-0 flex-1 font-bk-body text-xs leading-normal text-bk-ink-soft", align)}>
          <b data-i18n-field className="block truncate text-sm font-semibold text-bk-ink">
            {chosen.map((s) => s.name).join(" + ")}
          </b>
          <span data-i18n-field>
            {current ? (
              <>
                {dayWord(current.date, today, locale)}
                {wordComma(locale)}
                <TimeWords start={current.start} locale={locale} />
              </>
            ) : (
              bookingString("minutes", locale, { n: minutes })
            )}{" "}
            · <bdi dir="ltr">{formatPrice(total, locale)}</bdi>
          </span>
        </div>
        <button
          type="button"
          data-booking-cta
          data-booking-press
          tabIndex={chosen.length === 0 ? -1 : undefined}
          onClick={onBar}
          className="h-12 flex-none rounded-full px-5 font-bk-display text-base font-semibold transition-[background-color] duration-300"
          style={ready ? primary : { background: "var(--bk-primary-disabled, #9dbdb6)", color: "var(--bk-on-primary, #ffffff)" }}
        >
          {ready ? bookingString("book", locale) : bookingString("pick_time", locale)}
        </button>
      </div>
      <Sheet open={open} onClose={close} title={title} locale={locale} step={phase.kind}>
        {sheetBody}
        {phase.kind === "form" && status === "unconfirmed" && !error && (
          <p role="alert" className={cn("mx-1 mt-2 font-bk-body text-[12.5px] font-semibold text-bk-danger", align)}>
            {bookingString("unconfirmed", locale)}
          </p>
        )}
      </Sheet>
    </>
  );
}
