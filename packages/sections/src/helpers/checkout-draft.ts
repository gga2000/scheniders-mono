// =====================================================================
// checkout-draft: the cart checkout survives a reload of this tab
// =====================================================================
// The same promise order-draft makes for the product page's own form: on a
// bad line shoppers reload, and came back to empty fields and a NEW
// idempotency key, so the next tap could place a second order for one that
// had already landed. The typed fields and the key of an unanswered order are
// kept in sessionStorage (this tab only) until the order is placed.
// =====================================================================

import { governorate, isRecord, str, strOrNull } from "./order-draft";

export interface CheckoutDraftForm {
  customer_name: string;
  phone: string;
  email: string;
  governorate_code: string;
  city: string;
  address_details: string;
  notes: string;
}

/** An order that was sent and never answered: it may have been placed. */
export interface UnansweredOrder {
  idempotencyKey: string;
  purchaseEventId: string | null;
  /** What was in the cart (`cartSignature`): a changed cart is a new order. */
  cart: string;
}

export interface CheckoutDraft {
  form: CheckoutDraftForm;
  unanswered: UnansweredOrder | null;
}

const KEY_PREFIX = "schn:checkout-draft:";

export function checkoutDraftKey(tenantId: string): string {
  return `${KEY_PREFIX}${tenantId}`;
}

/** The cart as one comparable string. */
export function cartSignature(
  items: ReadonlyArray<{ product_id: string; variant_id?: string | null; line_key?: string; quantity: number; price: number }>,
  couponCode: string | null | undefined,
): string {
  return JSON.stringify([
    items.map((i) => [i.product_id, i.variant_id ?? null, i.line_key ?? null, i.quantity, i.price]),
    couponCode ?? null,
  ]);
}

function readUnanswered(value: unknown): UnansweredOrder | null {
  if (!isRecord(value)) return null;
  const idempotencyKey = strOrNull(value.idempotencyKey);
  const cart = strOrNull(value.cart);
  if (!idempotencyKey || !cart) return null;
  return { idempotencyKey, cart, purchaseEventId: strOrNull(value.purchaseEventId) };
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
      unanswered: readUnanswered(parsed.unanswered),
    };
  } catch {
    // Storage blocked or the value corrupt: the form starts as on a first visit.
    return null;
  }
}

export function writeCheckoutDraft(tenantId: string, draft: CheckoutDraft): void {
  const { customer_name, phone, email, governorate_code, city, address_details, notes } = draft.form;
  try {
    window.sessionStorage.setItem(
      checkoutDraftKey(tenantId),
      JSON.stringify({
        form: { customer_name, phone, email, governorate_code, city, address_details, notes },
        unanswered: draft.unanswered,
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
