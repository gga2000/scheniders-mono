import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import {
  BONUS_BASE_IQD,
  BONUS_PER_PAYER_IQD,
  bonusMonths,
  leftButCounted,
  monthsParamSchema,
  payingMerchantsSchema,
} from "@/lib/paying-merchants";

export const dynamic = "force-dynamic";

/** The support staff rows the bonus counts, as admin_users holds them. */
const staffRowsSchema = z.array(
  z.object({
    user_id: z.string(),
    display_name: z.string().nullable(),
    is_active: z.boolean(),
    created_at: z.string(),
    deactivated_at: z.string().nullable(),
  }),
);

/**
 * GET /api/staff-bonus?months=6: each team member's pay per month,
 * 250,000 + 1,000 x shops paying at the month's end (handoff B12 item 4,
 * Q10), for the month still running and the last `months` months. The team
 * is the support staff logins; super admins are the owners and the audit
 * login. A month pays the members on the team at its end: joined by then,
 * and on now or switched off only after it (lib/paying-merchants onTeamAt).
 * `people` is today's team; `left` names those switched off since who still
 * count in a listed month. Read-only numbers for Ali to pay by hand, so only
 * a login that manages staff pay may read them.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "manage_commissions");
  if (auth instanceof NextResponse) return auth;

  const months = monthsParamSchema.safeParse(new URL(request.url).searchParams.get("months") ?? undefined);
  if (!months.success) {
    return NextResponse.json({ error: "months must be a whole number from 1 to 36" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient();
    const [paying, team] = await Promise.all([
      supabase.rpc("admin_paying_merchants", { p_months: months.data }).then(({ data, error }) => {
        if (error) throw error;
        return payingMerchantsSchema.parse(data);
      }),
      // Switched-off logins too: a month that ended pays the people on the team at its end (audit E-02).
      supabase
        .from("admin_users")
        .select("user_id, display_name, is_active, created_at, deactivated_at")
        .eq("admin_role", "support_staff")
        .order("display_name", { ascending: true })
        .then(({ data, error }) => {
          if (error) throw error;
          return staffRowsSchema.parse(data);
        }),
    ]);
    const members = team.map((p) => ({
      id: p.user_id,
      name: p.display_name,
      joinedAt: p.created_at,
      active: p.is_active,
      leftAt: p.deactivated_at,
    }));
    const bonus = bonusMonths(paying, members);
    return NextResponse.json({
      basePerPersonIqd: BONUS_BASE_IQD,
      perPayerIqd: BONUS_PER_PAYER_IQD,
      people: members.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name })),
      left: leftButCounted(bonus, members).map(({ member, lastMonth }) => ({ id: member.id, name: member.name, lastMonth })),
      months: bonus,
    });
  } catch (error) {
    console.error("Staff bonus API error:", error);
    return NextResponse.json({ error: "Failed to load the staff bonus" }, { status: 500 });
  }
}
