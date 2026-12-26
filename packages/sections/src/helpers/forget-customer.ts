// =====================================================================
// «مو إنت؟»: this phone no longer knows its customer
// =====================================================================
// Phones are lent, shared and sold. What the pages keep (the details the
// forms fill in, an order half written) goes here. Which orders were made on
// this phone and where they went stand in cookies that only the store can
// take back; the home page greets by them.
// =====================================================================

import { clearCheckoutDraft } from "./checkout-draft";
import { clearCustomerMemory } from "./customer-memory";
import { clearOrderDrafts } from "./order-draft";

/** False when the store could not be reached: it still knows them. */
export async function forgetCustomer(tenantId: string): Promise<boolean> {
  clearCustomerMemory(tenantId);
  clearCheckoutDraft(tenantId);
  clearOrderDrafts(tenantId);
  try {
    const res = await fetch("/api/forget-me", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenant_id: tenantId }),
      // The shopper may be leaving the page already.
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}
