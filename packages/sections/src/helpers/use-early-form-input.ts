"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { takeEarlyInput, type EarlyField } from "./early-form";

/**
 * Fires the field's own `onChange` for text that is already in it. React skips
 * an input event whose value it has already seen, and it saw this one when it
 * hydrated. Assigning through the element clears what React remembers;
 * assigning through the prototype puts the text back without telling it.
 */
function replayTyped(field: EarlyField): void {
  const typed = field.value;
  const prototype =
    field instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
  const setValue = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (!setValue) return;
  field.value = "";
  setValue.call(field, typed);
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/**
 * Hands a form what the shopper did before the page's scripts ran (see
 * early-form.ts): the typed fields go through their own `onChange`, then a
 * waiting submit is sent once that state is in. Call it AFTER the effects
 * that restore a draft or a remembered customer, so fresh typing wins.
 */
export function useEarlyFormInput(formRef: RefObject<HTMLFormElement | null>): void {
  const [submitWaiting, setSubmitWaiting] = useState(false);
  const [typedIn, setTypedIn] = useState(false);

  const typedRef = useRef<EarlyField[]>([]);

  useLayoutEffect(() => {
    if (!formRef.current) return;
    const { fields, submitted } = takeEarlyInput(formRef.current);
    typedRef.current.push(...fields);
    if (submitted) setSubmitWaiting(true);
  }, [formRef]);

  useEffect(() => {
    const texts = typedRef.current.splice(0).filter(
      (field) => !(field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio")),
    );
    // The form also missed the focus that says "the shopper has started".
    texts[0]?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    texts.forEach(replayTyped);
    setTypedIn(true);
  }, []);

  useEffect(() => {
    if (submitWaiting && typedIn) formRef.current?.requestSubmit();
  }, [submitWaiting, typedIn, formRef]);
}
