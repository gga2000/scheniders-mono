import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { needsMoneyAnswerSchema, type NeedsMoneyShop } from "@/lib/needs-money";
import { readShopStopFacts } from "@/lib/shop-stop-read";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import { logActor } from "@/lib/shop-timeline";

/**
 * GET /api/money-desk/needs-money — the money desk's Needs money tab (n1):
 * customer shops that are locked, in debt, renewing short or about two days
 * from an empty wallet, most urgent first, with the owner's phone for the
 * reminder (n2) and who sent the last one. Read by staff who check payments.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_shops_needing_money");
    if (error) throw error;
    const answer = needsMoneyAnswerSchema.parse(data);
    const [profiles, stopFacts] = await Promise.all([
      readStaffProfiles(
        supabase,
        answer.shops.map((shop) => shop.last_reminder?.admin_user_id),
      ),
      readShopStopFacts(
        supabase,
        answer.shops.map((shop) => shop.tenant_id),
      ),
    ]);
    const names = staffNames(profiles);
    const shops: NeedsMoneyShop[] = answer.shops.map(({ last_reminder, ...shop }) => ({
      ...shop,
      last_reminder: last_reminder
        ? { at: last_reminder.at, by: logActor({ ...last_reminder, admin_label: null }, names) }
        : null,
      stop_facts: stopFacts?.get(shop.tenant_id) ?? null,
    }));
    return NextResponse.json({ checked_at: answer.checked_at, shops });
  } catch (error) {
    console.error("Needs money API error:", error);
    return NextResponse.json({ error: "Failed to load the shops that need money" }, { status: 500 });
  }
}
