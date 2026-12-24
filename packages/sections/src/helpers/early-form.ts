// =====================================================================
// Early form input: what a shopper does before the page's scripts run
// =====================================================================
// The server paints the order form seconds before its JavaScript arrives on a
// slow phone link. Until then a tap on "order" was a plain browser submit:
// the page reloaded, the typed details were lost and the phone number landed
// in the address bar. Text typed early stayed on screen, but the form's own
// state never heard of it.
//
// The root layout runs `earlyFormScript()` in <head>. It remembers the fields
// typed into and the form submitted, and stops the reload. When the form
// comes alive, `useEarlyFormInput` (use-early-form-input.ts) hands both over.
//
// An "add to cart" button spreads `useEarlyTap(add)` (use-early-tap.ts): a tap
// before the scripts run is remembered the same way and adds once they do.
//
// A form with an `action` (the search boxes) works without JavaScript and is
// left alone.
// =====================================================================

/** On a form whose submit is waiting for the page's scripts; the storefront's
 *  globals.css dims its button. */
export const EARLY_SUBMIT_ATTR = "data-early-submit";

/** Holds an add-to-cart button's id, so an early tap on it can be found. */
export const EARLY_TAP_ATTR = "data-early-tap";
/** On such a button while its tap is waiting; dimmed like a waiting order. */
export const EARLY_TAPPED_ATTR = "data-early-tapped";

export type EarlyField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

interface EarlyFormRecord {
  fields: EarlyField[];
  /** Weak: a form the shopper has left must not keep its whole page in memory. */
  live: WeakSet<HTMLFormElement>;
  /** The last submit of each form that was not alive yet. */
  submits: { form: HTMLFormElement; event: Event }[];
  /** By button id: the tap that waits, false once the button is alive. */
  taps: Record<string, Event | false>;
  /** When the first form or add button came alive, ms since the page opened. */
  aliveAt?: number;
  /** The shopper typed or tapped before that. */
  early?: boolean;
}

declare global {
  interface Window {
    __earlyForm?: EarlyFormRecord;
  }
}

/**
 * Self-contained on purpose: `earlyFormScript` serialises it into the page,
 * so it may not use anything declared outside its own body. ES5 syntax only.
 */
export function recordEarlyForms(attr: string, tapAttr: string, tappedAttr: string): void {
  const record: EarlyFormRecord = { fields: [], live: new WeakSet(), submits: [], taps: {} };
  window.__earlyForm = record;

  function onTyped(event: Event): void {
    const field = event.target as EarlyField;
    const form = field.form;
    if (!form || form.hasAttribute("action") || record.live.has(form)) return;
    // Fields of a page the shopper has left go, and their page with them.
    record.fields = record.fields.filter(function (known) { return known.isConnected && known !== field; });
    record.fields.push(field);
  }
  document.addEventListener("input", onTyped, true);

  document.addEventListener(
    "submit",
    function (event: Event): void {
      const form = event.target as HTMLFormElement;
      if (form.hasAttribute("action")) return;
      event.preventDefault();
      if (record.live.has(form)) return;
      form.setAttribute(attr, "");
      record.submits = record.submits.filter(function (known) { return known.form.isConnected; });
      record.submits.push({ form: form, event: event });
    },
    true,
  );

  document.addEventListener(
    "click",
    function (event: Event): void {
      const button = (event.target as Element).closest("[" + tapAttr + "]");
      const id = button && button.getAttribute(tapAttr);
      if (!button || !id || record.taps[id] === false) return;
      record.taps[id] = event;
      button.setAttribute(tappedAttr, "");
    },
    true,
  );
}

/** The inline script for the document head. */
export function earlyFormScript(): string {
  return `(${recordEarlyForms.toString()})(${[EARLY_SUBMIT_ATTR, EARLY_TAP_ATTR, EARLY_TAPPED_ATTR].map((attr) => JSON.stringify(attr)).join(",")});`;
}

/**
 * Whether something remembered must still be done. React wakes a part of the
 * page inside the very tap that lands on it and then handles that tap itself,
 * so a tap still on its way through the page is React's; one that has ended
 * was missed. Only true to life when asked from a layout effect, which runs
 * inside that wake-up.
 */
function wasMissed(event: Event | false | undefined): boolean {
  return event instanceof Event && event.eventPhase === Event.NONE;
}

/** Marks the form alive and returns what happened to it before that. Call it
 *  from a layout effect (see wasMissed). */
export function takeEarlyInput(form: HTMLFormElement): { fields: EarlyField[]; submitted: boolean } {
  const record = window.__earlyForm;
  if (!record || record.live.has(form)) return { fields: [], submitted: false };
  record.live.add(form);
  record.aliveAt ??= performance.now();
  const fields = record.fields.filter((field) => field.form === form);
  record.fields = record.fields.filter((field) => field.form !== form);
  const submits = record.submits.filter((submit) => submit.form === form);
  record.submits = record.submits.filter((submit) => submit.form !== form);
  form.removeAttribute(EARLY_SUBMIT_ATTR);
  if (submits.length > 0 || fields.length > 0) record.early = true;
  return { fields, submitted: submits.length > 0 && submits.every((submit) => wasMissed(submit.event)) };
}

/** Marks the button alive and says whether a tap on it was missed before that.
 *  Call it from a layout effect (see wasMissed). */
export function takeEarlyTap(id: string): boolean {
  const record = window.__earlyForm;
  if (!record) return false;
  const tap = record.taps[id];
  record.taps[id] = false;
  record.aliveAt ??= performance.now();
  if (!tap) return false;
  record.early = true;
  document.querySelector(`[${EARLY_TAP_ATTR}="${id}"]`)?.removeAttribute(EARLY_TAPPED_ATTR);
  return wasMissed(tap);
}
