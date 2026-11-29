import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";

/**
 * GET /api/prime-link-requests — shops whose Prime link is not made yet, and
 * why (Fermi A3): Prime has not linked the account to our system, another
 * shop uses the account (our team approves), the shop is picking a Prime
 * shop, no active shop, or Prime not answering. With the Prime account the
 * merchant app found, so an approval needs no lookup. A shop with no Prime
 * account asks us to open one (kind 'new'): what to create, never its
 * password. Oldest first.
 *
 * Each request carries `holders`: the other shops already on the same Prime
 * account (F-01), as linked (a live link), holds (proved it with a code, or
 * the new account we made for it) or asked (an open request with no proof,
 * which holds nothing). `code_verified_login` is the account the shop proved
 * with its WhatsApp code (D-01), or null.
 * Read by every active admin; approving needs `link_prime`, and sharing an
 * account another shop holds, or linking without the code an account a code
 * can still reach, needs `override_prime_link`.
 */
const holderSchema = z.object({
  request_id: z.string(),
  tenant_id: z.string(),
  business_name: z.string().nullable(),
  slug: z.string().nullable(),
  how: z.enum(["linked", "holds", "asked"]),
});

export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("prime_link_requests")
      .select(
        "id, tenant_id, prime_phone, created_at, outcome, checked_at, prime_login_id, prime_name, prime_shop_id, prime_shops, kind, new_name, new_state, new_login_id, approved_at, code_verified_login, tenants(business_name, slug)",
      )
      .is("linked_at", null)
      .order("created_at", { ascending: true })
      .limit(50);
    if (error) throw error;
    const requests = z.array(z.looseObject({ id: z.string() })).parse(data ?? []);
    if (requests.length === 0) return NextResponse.json({ requests });

    const { data: held, error: heldError } = await supabase.rpc("prime_link_request_holders", {
      _request_ids: requests.map((r) => r.id),
    });
    if (heldError) throw heldError;
    const holders = z.array(holderSchema).parse(held ?? []);
    return NextResponse.json({
      requests: requests.map((r) => ({
        ...r,
        holders: holders
          .filter((h) => h.request_id === r.id)
          .map(({ tenant_id, business_name, slug, how }) => ({ tenant_id, business_name, slug, how })),
      })),
    });
  } catch (error) {
    console.error("Prime link requests API error:", error);
    return NextResponse.json({ error: "Failed to load Prime link requests" }, { status: 500 });
  }
}
