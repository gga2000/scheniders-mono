import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { closeRefusal, moneyCloseRowsSchema, saveCloseSchema } from "@/lib/money-close";
import { moneyDaySchema } from "@/lib/money-in-day";
import { withReceiptLinks } from "@/lib/receipt-links";

export const dynamic = "force-dynamic";

/** GET ?day=YYYY-MM-DD: the day and the last seven, each with its close, and the day's receipts with their photos. */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const typed = new URL(request.url).searchParams.get("day");
  const day = typed ? moneyDaySchema.safeParse(typed) : null;
  if (day && !day.success) {
    return NextResponse.json({ error: day.error.issues[0]?.message ?? "Not a day" }, { status: 400 });
  }
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_money_close", day ? { _day: day.data } : {});
    if (error) throw error;
    const close = moneyCloseRowsSchema.parse(data);
    return NextResponse.json({ ...close, receipts: await withReceiptLinks(supabase, close.receipts) });
  } catch (error) {
    console.error("[money-close] read failed:", error);
    return NextResponse.json({ error: "Failed to read the day's close" }, { status: 500 });
  }
}

/**
 * POST {day, qi_iqd, zain_iqd, note}: closes the day, or corrects its close.
 * admin_money_close_save checks the person again and writes the staff log.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const parsed = saveCloseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }
  const { error } = await createAdminClient().rpc("admin_money_close_save", {
    _admin: auth.user.id,
    _day: parsed.data.day,
    _qi: parsed.data.qi_iqd,
    _zain: parsed.data.zain_iqd,
    _note: parsed.data.note || null,
  });
  const refusal = closeRefusal(error);
  if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });
  if (error) {
    console.error("[money-close] save failed:", error.message);
    return NextResponse.json({ error: "The day was not closed. Try again." }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
