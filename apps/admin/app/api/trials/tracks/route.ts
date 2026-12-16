import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { trialTracksSchema } from "@/lib/trial-tracks";

/**
 * Every shop on trial with the day each setup step was done and its store
 * check, counted in the database in one read (admin_trial_tracks). A failed
 * or misshapen read answers 500, never an empty track.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  const { data, error } = await createAdminClient().rpc("admin_trial_tracks");
  if (error) {
    console.error("Trial tracks read failed:", error);
    return NextResponse.json({ error: "Failed to read the trial tracks" }, { status: 500 });
  }
  const parsed = trialTracksSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Trial tracks came back misshapen:", parsed.error.issues[0]);
    return NextResponse.json({ error: "Failed to read the trial tracks" }, { status: 500 });
  }
  return NextResponse.json({ tracks: parsed.data });
}
