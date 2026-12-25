// =====================================================================
// Early steps: the express order form opens its next step before the
// page's scripts run
// =====================================================================
// That form shows only the phone number at first and opens the rest a step at
// a time. The server paints it seconds before its JavaScript arrives on a slow
// phone link, and until then a finished number opened nothing.
// `earlyStepsScript()` runs right after `earlyFormScript()` in <head> and does
// the first steps itself, by the rules of express-form.tsx and order-line.tsx:
//
//   - a label rises off a field that is focused or filled
//   - the number is grouped as it is typed; a complete one shows its check and
//     opens the name, the name opens the address, the address opens the rest
//   - a tap on a button with EARLY_TOGGLE_ATTR opens the room it controls
//
// It only sets attributes and field values. React keeps an attribute it did
// not expect, but throws the server's HTML away over an unexpected element or
// text. How the marks look is in the storefront's globals.css. Once the form's
// own state has all of it, `settleEarlySteps` takes the marks off.
// =====================================================================

import { EARLY_FORM_ATTR } from "./early-form";

/** On a box that opens by its grid row, says so in `data-open`, and whose only
 *  child is inert while closed. */
export const EARLY_ROOM_ATTR = "data-early-room";
/** On a room the script has opened. */
export const EARLY_OPEN_ATTR = "data-early-open";
/** On a button whose tap opens or closes the room its aria-controls is in. */
export const EARLY_TOGGLE_ATTR = "data-early-toggle";
/** On a floating field whose label the script has raised. */
export const EARLY_FLOATED_ATTR = "data-early-floated";
/** On the floating field of a complete phone number. */
export const EARLY_COMPLETE_ATTR = "data-early-complete";

/** How long a typed name (2+ letters) rests before the address step opens
 *  without waiting for the shopper to leave the field. Input debounce, not an
 *  animation: motion durations come from --bk-*. */
export const NAME_SETTLE_MS = 900;

interface StepMarks {
  form: string;
  room: string;
  open: string;
  toggle: string;
  floated: string;
  complete: string;
  settleMs: number;
}

/**
 * Self-contained on purpose: `earlyStepsScript` serialises it into the page,
 * so it may not use anything declared outside its own body. ES5 syntax only.
 */
export function runEarlySteps(marks: StepMarks): void {
  const settledNames = new WeakSet<HTMLFormElement>();
  let nameTimer = 0;

  /** The form of an element, while it waits for its scripts and has steps. */
  function steppedForm(el: Element): HTMLFormElement | null {
    const form = el.closest("form");
    const record = window.__earlyForm;
    return form && record && form.hasAttribute(marks.form) && !record.live.has(form) && stageOf(form, "name") ? form : null;
  }

  function stageOf(form: HTMLFormElement, step: string): Element | null {
    return form.querySelector('[data-stage="' + step + '"]');
  }

  function setMark(el: Element | null, mark: string, on: boolean): void {
    if (!el) return;
    if (on) el.setAttribute(mark, "");
    else el.removeAttribute(mark);
  }

  function setRoom(room: Element | null, open: boolean): void {
    if (!room || room.getAttribute("data-open") === "true" || room.hasAttribute(marks.open) === open) return;
    setMark(room, marks.open, open);
    setMark(room.firstElementChild, "inert", !open);
  }

  /** phoneDigits of pdp_express/phone.ts. */
  function phoneDigits(text: string): string {
    return text
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x660); })
      .replace(/[\u06f0-\u06f9]/g, function (c) { return String(c.charCodeAt(0) - 0x6f0); })
      .replace(/\D/g, "")
      .replace(/^(?:00964|964(?=\d))0?/, "0")
      .replace(/^7/, "07");
  }

  function valueOf(form: HTMLFormElement, name: string): string {
    const field = form.elements.namedItem(name);
    return field && "value" in field ? String(field.value).trim() : "";
  }

  /** Opens and closes the steps by what is in the fields now. */
  function openSteps(form: HTMLFormElement, focused: Element | null): void {
    const nameStage = stageOf(form, "name");
    const addressStage = stageOf(form, "address");
    const extrasStage = stageOf(form, "extras");
    const isIn = function (stage: Element | null) { return !!stage && stage.contains(focused); };

    const phone = form.elements.namedItem("phone");
    const complete = /^07[5789]\d{8}$/.test(phoneDigits(valueOf(form, "phone")));
    if (phone instanceof Element) setMark(phone.closest("[data-floated]"), marks.complete, complete);

    const name = valueOf(form, "name");
    const address = valueOf(form, "address");
    const governorate = form.elements.namedItem("governorate");
    const picked = governorate instanceof HTMLSelectElement ? governorate.options[governorate.selectedIndex] : null;

    const extras =
      (!!picked && picked.value !== "" && address !== "") ||
      valueOf(form, "landmark") !== "" ||
      valueOf(form, "alt_phone") !== "" ||
      valueOf(form, "notes") !== "" ||
      isIn(extrasStage);
    const rest =
      extras ||
      (name.length >= 2 && settledNames.has(form)) ||
      address !== "" ||
      // One the server filled in is not something chosen on this visit.
      (!!picked && !picked.defaultSelected) ||
      isIn(addressStage);

    setRoom(nameStage, rest || complete || name !== "" || isIn(nameStage));
    setRoom(addressStage, rest);
    setRoom(extrasStage, extras);
  }

  function onField(event: Event): void {
    const field = event.target as HTMLInputElement;
    const form = field.form && steppedForm(field);
    if (!form) return;
    const focused = event.type === "focusout" ? ((event as FocusEvent).relatedTarget as Element | null) : document.activeElement;

    if (event.type === "input" && field.type === "tel" && field.selectionStart === field.value.length) {
      const digits = phoneDigits(field.value);
      field.value = [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7)].filter(Boolean).join(" ");
    }
    setMark(field.closest("[data-floated]"), marks.floated, field.value !== "" || focused === field);

    if (field.name === "name" && event.type !== "focusin") {
      clearTimeout(nameTimer);
      const settle = function (): void {
        if (field.value.trim().length >= 2) settledNames.add(form);
      };
      if (event.type === "focusout") settle();
      else {
        nameTimer = window.setTimeout(function () {
          if (!steppedForm(field)) return;
          settle();
          openSteps(form, document.activeElement);
        }, marks.settleMs);
      }
    }
    openSteps(form, focused);
  }
  document.addEventListener("input", onField, true);
  document.addEventListener("focusin", onField, true);
  document.addEventListener("focusout", onField, true);

  document.addEventListener(
    "click",
    function (event: Event): void {
      const button = (event.target as Element).closest("[" + marks.toggle + "]");
      if (!button || !steppedForm(button)) return;
      const controlled = document.getElementById(button.getAttribute("aria-controls") || "");
      const room = controlled && controlled.closest("[" + marks.room + "]");
      if (room) setRoom(room, !room.hasAttribute(marks.open));
    },
    true,
  );
}

/** The inline script for the document head. It reads what `earlyFormScript`
 *  sets up, so it goes after it. */
export function earlyStepsScript(): string {
  const marks: StepMarks = {
    form: EARLY_FORM_ATTR,
    room: EARLY_ROOM_ATTR,
    open: EARLY_OPEN_ATTR,
    toggle: EARLY_TOGGLE_ATTR,
    floated: EARLY_FLOATED_ATTR,
    complete: EARLY_COMPLETE_ATTR,
    settleMs: NAME_SETTLE_MS,
  };
  return `(${runEarlySteps.toString()})(${JSON.stringify(marks)});`;
}

/**
 * Takes the script's marks off a form whose own state now has everything. A
 * room that state keeps closed gets its `inert` back: React believes it never
 * left.
 */
export function settleEarlySteps(form: HTMLFormElement): void {
  form.querySelectorAll(`[${EARLY_OPEN_ATTR}]`).forEach((room) => {
    if (room.getAttribute("data-open") !== "true") room.firstElementChild?.setAttribute("inert", "");
    room.removeAttribute(EARLY_OPEN_ATTR);
  });
  for (const mark of [EARLY_FLOATED_ATTR, EARLY_COMPLETE_ATTR]) {
    form.querySelectorAll(`[${mark}]`).forEach((field) => field.removeAttribute(mark));
  }
}
