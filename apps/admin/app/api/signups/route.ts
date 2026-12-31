import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { readSignups } from "@/lib/signups";

/** The phone app's Sign-ups page: the newest shops and today's count. */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    return NextResponse.json(await readSignups(createAdminClient(), new Date()));
  } catch (error) {
    console.error("Sign-ups API error:", error);
    return NextResponse.json({ error: "Failed to fetch sign-ups" }, { status: 500 });
  }
}
