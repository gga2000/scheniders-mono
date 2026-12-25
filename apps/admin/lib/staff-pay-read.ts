import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";
import { payingMerchantsSchema, type PayingMerchants } from "@/lib/paying-merchants";
import { payMarkRowsSchema, payMonths, staffPayMonth, type StaffMember, type StaffPayMonth } from "@/lib/staff-pay";

type AdminClient = ReturnType<typeof createAdminClient>;

/** The support staff rows the pay counts, as admin_users holds them. */
const staffRowsSchema = z.array(
  z.object({
    user_id: z.string(),
    display_name: z.string().nullable(),
    is_active: z.boolean(),
    created_at: z.string(),
    deactivated_at: z.string().nullable(),
  }),
);

/** The paying report over the last `months` months and the support staff, switched-off logins too: a month that ended pays the people on the team at its end (audit E-02). */
export async function readPayBasis(supabase: AdminClient, months: number): Promise<{ report: PayingMerchants; members: StaffMember[] }> {
  const [report, team] = await Promise.all([
    supabase.rpc("admin_paying_merchants", { p_months: months }).then(({ data, error }) => {
      if (error) throw error;
      return payingMerchantsSchema.parse(data);
    }),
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
  return {
    report,
    members: team.map((p) => ({
      id: p.user_id,
      name: p.display_name,
      joinedAt: p.created_at,
      active: p.is_active,
      leftAt: p.deactivated_at,
    })),
  };
}

/** The marks in force on a month. */
async function readMarks(supabase: AdminClient, month: string) {
  const { data, error } = await supabase
    .from("admin_staff_pay_marks")
    .select("id, admin_user_id, person_name, amount_iqd, payers, marked_at, marked_by_name")
    .eq("month", `${month}-01`)
    .is("undone_at", null);
  if (error) throw error;
  return payMarkRowsSchema.parse(data);
}

/** One month of staff pay with its marks. `month` is one of payMonths(this month). */
export async function readStaffPayMonth(supabase: AdminClient, month: string, thisMonth: string): Promise<StaffPayMonth> {
  // admin_paying_merchants takes 1 to 36 past months.
  const back = Math.min(36, Math.max(1, payMonths(thisMonth).indexOf(month)));
  const [{ report, members }, marks] = await Promise.all([readPayBasis(supabase, back), readMarks(supabase, month)]);
  const answer = staffPayMonth(month, report, members, marks);
  if (!answer) throw new Error(`the paying report does not reach ${month}`);
  return answer;
}
