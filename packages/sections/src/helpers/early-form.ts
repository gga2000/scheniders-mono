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
// A form with an `action` (the search boxes) works without JavaScript and is
// left alone.
// =====================================================================

/** On a form whose submit is waiting for the page's scripts; the storefront's
 *  globals.css dims its button. */
export const EARLY_SUBMIT_ATTR = "data-early-submit";

export type EarlyField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

interface EarlyFormRecord {
  fields: EarlyField[];
  /** Weak: a form the shopper has left must not keep its whole page in memory. */
  live: WeakSet<HTMLFormElement>;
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
export function recordEarlyForms(attr: string): void {
  const record: EarlyFormRecord = { fields: [], live: new WeakSet() };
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
      if (!record.live.has(form)) form.setAttribute(attr, "");
    },
    true,
  );
}

/** The inline script for the document head. */
export function earlyFormScript(): string {
  return `(${recordEarlyForms.toString()})(${JSON.stringify(EARLY_SUBMIT_ATTR)});`;
}

/** Marks the form alive and returns what happened to it before that. */
export function takeEarlyInput(form: HTMLFormElement): { fields: EarlyField[]; submitted: boolean } {
  const record = window.__earlyForm;
  if (!record || record.live.has(form)) return { fields: [], submitted: false };
  record.live.add(form);
  const fields = record.fields.filter((field) => field.form === form);
  record.fields = record.fields.filter((field) => field.form !== form);
  const submitted = form.hasAttribute(EARLY_SUBMIT_ATTR);
  form.removeAttribute(EARLY_SUBMIT_ATTR);
  return { fields, submitted };
}
