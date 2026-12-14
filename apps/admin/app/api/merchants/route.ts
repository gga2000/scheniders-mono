import { NextRequest, NextResponse } from "next/server";
import { forbidden, requireAdminFromRequest } from "@/lib/api-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { readMerchantsList } from "@/lib/merchants-list";

export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  const searchParams = request.nextUrl.searchParams;
  // "My calls due" reads the support desk's tasks, as GET /api/support/tasks does.
  if (searchParams.has("callsDue") && !hasPermission(auth.role, "handle_support")) return forbidden("handle_support");

  try {
    // Whose calls: the signed-in person, never an id from the query.
    const answer = await readMerchantsList(searchParams, { staffId: auth.user.id });
    if ("badRequest" in answer) return NextResponse.json({ error: answer.badRequest }, { status: 400 });
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Merchants API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch merchants" },
      { status: 500 }
    );
  }
}
