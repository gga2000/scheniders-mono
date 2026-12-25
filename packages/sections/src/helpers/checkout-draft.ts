// =====================================================================
// checkout-draft: the cart checkout survives a reload of this tab
// =====================================================================
// The same promise order-draft makes for the product page's own form: on a
// bad line shoppers reload, and came back to empty fields and a NEW
// idempotency key, so the next tap could place a second order for one that
// had already landed. The typed fields and the key of an unanswered order are
// kept in sessionStorage (this tab only) until the order is placed.
// =====================================================================

import { inEditorPreview } from "./editor-preview";
import { governorate, isRecord, readOrderKey, str } from "./order-draft";
import type { OrderKey } from "./order-submission";

export interface CheckoutDraftForm {
  customer_name: string;
  phone: string;
  email: string;
  governorate_code: string;
  city: string;
  address_details: string;
  notes: string;
}

export interface CheckoutDraft {
  form: CheckoutDraftForm;
  /** The order that was sent and never answered: it may have been placed, so
   *  the same order again keeps its key (orderKeyFor). */
  orderKey: OrderKey | null;
}

const KEY_PREFIX = "schn:checkout-draft:";

export function checkoutDraftKey(tenantId: string): string {
  return `${KEY_PREFIX}${tenantId}`;
}

export function readCheckoutDraft(tenantId: string): CheckoutDraft | null {
  try {
    const raw = window.sessionStorage.getItem(checkoutDraftKey(tenantId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.form)) return null;
    const f = parsed.form;
    return {
      form: {
        customer_name: str(f.customer_name),
        phone: str(f.phone),
        email: str(f.email),
        governorate_code: governorate(f.governorate_code),
        city: str(f.city),
        address_details: str(f.address_details),
        notes: str(f.notes),
      },
      orderKey: readOrderKey(parsed.orderKey),
    };
  } catch {
    // Storage blocked or the value corrupt: the form starts as on a first visit.
    return null;
  }
}

export function writeCheckoutDraft(tenantId: string, draft: CheckoutDraft): void {
  // Every page of the editor's preview starts over: a governorate brought back
  // into the form would price the button, and not the summary beside it.
  if (inEditorPreview()) return;
  const { customer_name, phone, email, governorate_code, city, address_details, notes } = draft.form;
  try {
    window.sessionStorage.setItem(
      checkoutDraftKey(tenantId),
      JSON.stringify({
        form: { customer_name, phone, email, governorate_code, city, address_details, notes },
        orderKey: draft.orderKey,
      }),
    );
  } catch {
    // Storage blocked or full: the order still submits; only a reload of
    // this tab would start over.
  }
}

export function clearCheckoutDraft(tenantId: string): void {
  try {
    window.sessionStorage.removeItem(checkoutDraftKey(tenantId));
  } catch {
    // Storage blocked: nothing was ever saved to clear.
  }
}

/** The restored form: every non-empty draft field wins over what the first render had. */
export function mergeCheckoutDraft<T extends CheckoutDraftForm>(current: T, draft: CheckoutDraftForm): T {
  return {
    ...current,
    customer_name: draft.customer_name || current.customer_name,
    phone: draft.phone || current.phone,
    email: draft.email || current.email,
    governorate_code: draft.governorate_code || current.governorate_code,
    city: draft.city || current.city,
    address_details: draft.address_details || current.address_details,
    notes: draft.notes || current.notes,
  };
}
