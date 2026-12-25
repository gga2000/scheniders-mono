import { cookies } from "next/headers";
import { CREDIT_COOKIE, creditCodeFromCookie } from "@scheniders/shared";
import type { createSupabaseServiceClient } from "./supabase/server";

// =====================================================================
// Sorry credit at checkout
// =====================================================================
// The credit waiting on the buyer's number comes off their order by itself,
// whether or not they opened the link that tells them about it. The database
// takes it in the same transaction as the order
// (create_storefront_order_with_credit), and refuses with this HINT when
// another order took it after this one was priced.
// =====================================================================

const CREDIT_CHANGED_HINT = "CREDIT_CHANGED";

export const CREDIT_CHANGED_MESSAGE = "رصيدك تغيّر هسه لأن انسجّل طلب ثاني بنفس الرقم. أكّد الطلب مرة ثانية.";
export const CREDIT_UNREAD_MESSAGE = "ما كدرنا نتأكد من رصيدك. جرّب مرة ثانية.";

export function creditChanged(error: { hint?: string | null } | null | undefined): boolean {
  return error?.hint === CREDIT_CHANGED_HINT;
}

/** What waits on the buyer's number, and whether this browser may be told: only one that came by that number's own link. */
export interface CustomerCredit {
  left: number;
  shown: boolean;
}

/**
 * `null` when it could not be read and this browser came with a credit link,
 * so the form may have shown it: the order then stops rather than charge
 * more. For anyone else a failed read is no credit, never a lost order.
 */
export async function readCustomerCredit(
  supabase: ReturnType<typeof createSupabaseServiceClient>,
  tenantId: string,
  phone: string,
): Promise<CustomerCredit | null> {
  const code = creditCodeFromCookie(tenantId, (await cookies()).get(CREDIT_COOKIE)?.value);
  const [credit, link] = await Promise.all([
    supabase.rpc("customer_credit_left", { _tenant_id: tenantId, _phone: phone }),
    code ? supabase.rpc("customer_credit_by_link", { _tenant_id: tenantId, _code: code, _phone: phone }) : null,
  ]);
  if (credit.error) {
    console.error("[checkout] sorry credit read failed:", credit.error.message);
    return code ? null : { left: 0, shown: false };
  }
  if (link?.error) console.error("[checkout] sorry credit link read failed:", link.error.message);
  return { left: credit.data, shown: link?.data?.[0]?.same_phone === true };
}
