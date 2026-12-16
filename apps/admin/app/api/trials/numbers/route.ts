import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { trialNumbersSchema } from "@/lib/trial-numbers";

const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .nullable();

/**
 * A month of trials and why shops left (admin_trial_numbers). `?month=2026-12`
 * picks the month; none means this Baghdad month.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  const month = monthSchema.safeParse(request.nextUrl.searchParams.get("month"));
  if (!month.success) return NextResponse.json({ error: "Month must look like 2026-12" }, { status: 400 });

  const { data, error } = await createAdminClient().rpc("admin_trial_numbers", {
    _month: month.data ? `${month.data}-01` : undefined,
  });
  if (error) {
    console.error("Trial numbers read failed:", error);
    return NextResponse.json({ error: "Failed to read the trial numbers" }, { status: 500 });
  }
  const parsed = trialNumbersSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Trial numbers came back misshapen:", parsed.error.issues[0]);
    return NextResponse.json({ error: "Failed to read the trial numbers" }, { status: 500 });
  }
  return NextResponse.json(parsed.data);
}
