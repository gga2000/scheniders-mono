"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { takeEarlyInput, type EarlyField } from "./early-form";

/** A field the shopper filled early, and what it said when the form came alive. */
interface EarlyText {
  field: EarlyField;
  text: string;
}

/**
 * Fires the field's own `onChange` for text that is already in it. React skips
 * an input event whose value it has already seen, and it saw this one when it
 * hydrated. Assigning through the element clears what React remembers;
 * assigning through the prototype puts the text back without telling it.
 */
function replayTyped({ field, text }: EarlyText): void {
  const prototype =
    field instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
  const setValue = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (!setValue) return;
  field.value = "";
  setValue.call(field, text);
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/**
 * Hands a form what the shopper did before the page's scripts ran (see
 * early-form.ts): the typed fields go through their own `onChange`, then a
 * waiting submit is sent once that state is in. Call it AFTER the effects
 * that restore a draft or a remembered customer, so fresh typing wins.
 */
export function useEarlyFormInput(formRef: RefObject<HTMLFormElement | null>): void {
  // Both are emptied as they are used: a form that is put aside and shown
  // again runs its effects again, and must not type or order a second time.
  const [early, setEarly] = useState<{ texts: EarlyText[]; submitted: boolean } | null>(null);
  const [submitWaiting, setSubmitWaiting] = useState(false);

  // State set in a layout effect makes React run every effect and draw again
  // before the browser may deliver another touch. Without it there is a moment
  // in which the form is alive but does not know yet what was typed: a
  // governorate picked in it went back to empty, an order was refused as empty.
  useLayoutEffect(() => {
    if (!formRef.current) return;
    const { fields, submitted } = takeEarlyInput(formRef.current);
    if (fields.length === 0 && !submitted) return;
    const texts = fields
      .filter((field) => !(field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")))
      // Read here: that drawing puts the form's own empty value in the field.
      .map((field) => ({ field, text: field.value }));
    setEarly({ texts, submitted });
  }, [formRef]);

  useEffect(() => {
    if (!early) return;
    setEarly(null);
    // The form also missed the focus that says "the shopper has started".
    early.texts[0]?.field.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    early.texts.forEach(replayTyped);
    if (early.submitted) setSubmitWaiting(true);
  }, [early]);

  // A step after the typing, so the order is sent with it.
  useEffect(() => {
    if (!submitWaiting) return;
    setSubmitWaiting(false);
    formRef.current?.requestSubmit();
  }, [submitWaiting, formRef]);
}
