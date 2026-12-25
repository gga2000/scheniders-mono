"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { takeEarlyInput, type EarlyField, type EarlyInput } from "./early-form";
import { settleEarlySteps } from "./early-steps";

/** React's note of the text it last saw in a field. It skips an input event
 *  that brings the same text again. */
type Tracked = EarlyField & { _valueTracker?: { setValue: (seen: string) => void } };

/**
 * Fires the field's own `onChange` for text that is already in it, without
 * writing to the field: a write moves the cursor and cuts off the word a
 * phone keyboard is still composing, which then comes out twice.
 *
 * React saw the text when it hydrated, so its note is cleared first. And it
 * answers an event fired during its own commit by putting the field back to
 * the state it still has, the empty one, before it renders the text again.
 * Writes made during the event are dropped; the render that follows finds
 * the field as its new state wants it.
 */
function replayTyped(field: EarlyField): void {
  if (field instanceof HTMLSelectElement) {
    field.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  (field as Tracked)._valueTracker?.setValue("");
  const reacts = Object.getOwnPropertyDescriptor(field, "value");
  const read = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.get;
  if (read) Object.defineProperty(field, "value", { configurable: true, get: read, set: () => undefined });
  try {
    field.dispatchEvent(new Event("input", { bubbles: true }));
  } finally {
    if (reacts) Object.defineProperty(field, "value", reacts);
    else Reflect.deleteProperty(field, "value");
  }
}

/** The same for a tick box or an option, whose `onChange` listens for a click. */
function replayChosen(field: HTMLInputElement): void {
  if (field.checked === field.defaultChecked) return;
  field.checked = !field.checked;
  field.click();
}

const isChoice = (field: EarlyField): field is HTMLInputElement =>
  field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio");

/**
 * Hands a form what the shopper did before the page's scripts ran (see
 * early-form.ts), one thing a turn, so each finds the state left by the one
 * before: what was typed goes through the fields' own `onChange`, the fields
 * the shopper has left and the one they are in hear so, the missed taps are
 * made in order, and a waiting submit goes last. Call it AFTER the effects
 * that restore a draft or a remembered customer, so fresh typing wins. The
 * form spreads EARLY_FORM.
 */
export function useEarlyFormInput(formRef: RefObject<HTMLFormElement | null>): void {
  const known = useRef<HTMLFormElement | null>(null);
  const early = useRef<EarlyInput>({ fields: [], presses: [], submitted: false });
  const [turn, setTurn] = useState(0);
  const [, setWoken] = useState(false);

  // After every render: the form can appear later than the page around it.
  // State set in a layout effect makes React run every effect before the
  // browser may deliver another touch. Without it there is a moment in which
  // the form is alive but does not know yet what was typed: a governorate
  // picked in it went back to empty, an order was refused as empty.
  useLayoutEffect(() => {
    const form = formRef.current;
    if (!form || form === known.current) return;
    known.current = form;
    early.current = takeEarlyInput(form);
    const { fields, presses, submitted } = early.current;
    if (fields.length > 0 || presses.length > 0 || submitted) setWoken(true);
  });

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const { fields, presses, submitted } = early.current;
    const inside = form.contains(document.activeElement) ? document.activeElement : null;

    if (turn === 0) {
      if (fields.length > 0 || presses.length > 0 || submitted || inside) {
        // The form also missed the focus that says "the shopper has started".
        fields[0]?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
        fields.forEach((field) => (isChoice(field) ? replayChosen(field) : replayTyped(field)));
        setTurn(1);
      } else {
        settleEarlySteps(form);
      }
      return;
    }
    if (turn === 1) {
      fields
        .filter((field) => field !== inside)
        .forEach((field) => field.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
      inside?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      setTurn(2);
      return;
    }
    // Taps and the order are taken off as they are made: a form that is put
    // aside and shown again runs its effects again, and must not repeat them.
    const press = presses.shift();
    if (press) {
      press.click();
      setTurn(turn + 1);
      return;
    }
    settleEarlySteps(form);
    early.current.submitted = false;
    if (submitted) form.requestSubmit();
  }, [turn, formRef]);
}
