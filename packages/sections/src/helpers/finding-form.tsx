"use client";

// The one short form behind "tell us what you want" and "ask about this
// product": a line of text and, if the shopper likes, a phone number.

import { useEffect, useId, useRef, useState } from "react";
import { normalizeIraqiMobile } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import { findingString, type FindingString } from "./finding-strings";
import { readingRowClass, readingTextClass } from "./reading";
import { EARLY_FORM } from "./early-form";
import { useEarlyFormInput } from "./use-early-form-input";
import { cn, FIELD_BORDER, PRESSABLE } from "./utils";

export interface FindingSent {
  id: string | null;
  text: string;
  hasPhone: boolean;
}

const FIELD_STYLE = {
  backgroundColor: "var(--bk-surface, #ffffff)",
  border: FIELD_BORDER,
  borderRadius: "var(--bk-radius-input, 0.75rem)",
  color: "var(--bk-ink, #1a1a1a)",
} as const;

export function FindingForm({
  endpoint,
  payload,
  textName,
  initialText = "",
  maxLength,
  words,
  locale,
  onSent,
}: {
  endpoint: "/api/wishes" | "/api/questions";
  /** Sent beside the text and the phone. */
  payload: Record<string, string>;
  /** What the route calls the text. */
  textName: "wanted" | "question";
  initialText?: string;
  maxLength: number;
  words: { text: FindingString; example?: FindingString; phone: FindingString; phoneNote?: FindingString; send: FindingString };
  locale: LocaleCode;
  onSent: (sent: FindingSent) => void;
}) {
  const id = useId();
  // Read when sent, not kept in state: words typed before the page's scripts
  // are ready count too.
  const formRef = useRef<HTMLFormElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  // A search box that answers letter by letter changes the text to start
  // from. The field follows it until the shopper writes in it.
  const startedFrom = useRef(initialText);
  useEffect(() => {
    if (textRef.current?.value === startedFrom.current) textRef.current.value = initialText;
    startedFrom.current = initialText;
  }, [initialText]);
  // Until the scripts are ready a press would reload the page and lose the text.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // Tells the page this form is awake, or it takes every press for one that
  // still waits and leaves the button dim.
  useEarlyFormInput(formRef);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ field: "text" | "phone" | "form"; key: FindingString } | null>(null);

  async function send(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (sending) return;
    const wanted = (textRef.current?.value ?? "").trim();
    const phone = (phoneRef.current?.value ?? "").trim();
    if (wanted.length < 2) return setError({ field: "text", key: "tooShort" });
    const mobile = phone ? normalizeIraqiMobile(phone) : null;
    if (phone && !mobile) return setError({ field: "phone", key: "badPhone" });
    setError(null);
    setSending(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, [textName]: wanted, ...(mobile ? { phone: mobile } : {}) }),
      });
      if (!res.ok) {
        setError({ field: "form", key: res.status === 429 ? "tooMany" : "failed" });
        return;
      }
      const body = (await res.json()) as { id?: string; text?: string; has_phone?: boolean };
      onSent({ id: body.id ?? null, text: body.text ?? wanted, hasPhone: body.has_phone ?? mobile !== null });
    } catch {
      setError({ field: "form", key: "failed" });
    } finally {
      setSending(false);
    }
  }

  const label = cn("block font-bk-body text-sm font-bold text-bk-ink", readingTextClass(locale));
  const field = cn(
    "mt-1.5 block w-full px-3 py-3 font-bk-body text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
    readingTextClass(locale),
  );
  const problem = (of: "text" | "phone" | "form") =>
    error?.field === of ? (
      <p id={`${id}-${of}-error`} role="alert" className={cn("mt-1.5 font-bk-body text-sm font-bold text-bk-ink", readingTextClass(locale))}>
        {findingString(error.key, locale)}
      </p>
    ) : null;

  return (
    <form ref={formRef} {...EARLY_FORM} suppressHydrationWarning onSubmit={send} noValidate className="flex flex-col gap-3">
      <div>
        <label htmlFor={`${id}-text`} className={label}>{findingString(words.text, locale)}</label>
        <textarea
          id={`${id}-text`}
          rows={2}
          ref={textRef}
          defaultValue={initialText}
          maxLength={maxLength}
          placeholder={words.example ? findingString(words.example, locale) : undefined}
          aria-invalid={error?.field === "text"}
          aria-describedby={error?.field === "text" ? `${id}-text-error` : undefined}
          className={cn(field, "resize-none")}
          style={FIELD_STYLE}
        />
        {problem("text")}
      </div>
      <div>
        <label htmlFor={`${id}-phone`} className={cn(label, "flex flex-wrap items-baseline gap-x-1.5", readingRowClass(locale))}>
          <span>{findingString(words.phone, locale)}</span>
          <span className="text-xs font-normal text-bk-ink-soft">({findingString("optional", locale)})</span>
        </label>
        <input
          id={`${id}-phone`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          ref={phoneRef}
          maxLength={20}
          placeholder={findingString("phoneExample", locale)}
          aria-invalid={error?.field === "phone"}
          aria-describedby={error?.field === "phone" ? `${id}-phone-error` : words.phoneNote ? `${id}-phone-note` : undefined}
          className={cn(field, "tabular-nums")}
          style={FIELD_STYLE}
        />
        {problem("phone")}
        {words.phoneNote ? (
          <p id={`${id}-phone-note`} className={cn("mt-1.5 font-bk-body text-xs text-bk-ink-soft", readingTextClass(locale))}>
            {findingString(words.phoneNote, locale)}
          </p>
        ) : null}
      </div>
      <button
        type="submit"
        disabled={sending || !ready}
        aria-busy={sending}
        className={cn("min-h-12 w-full px-5 py-3 font-bk-body text-base font-bold aria-busy:opacity-60", PRESSABLE)}
        style={{
          backgroundColor: "var(--bk-ink, #1a1a1a)",
          color: "var(--bk-surface, #ffffff)",
          borderRadius: "var(--bk-radius-input, 0.75rem)",
        }}
      >
        {findingString(sending ? "sending" : words.send, locale)}
      </button>
      {problem("form")}
    </form>
  );
}
