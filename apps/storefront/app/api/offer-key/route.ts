import { NextResponse } from "next/server";
import { noKeyCookie } from "@/lib/offer-key";

export const dynamic = "force-dynamic";

/** The shopper takes their code off (the strip's X, or an emptied field). */
export async function DELETE(): Promise<NextResponse> {
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(noKeyCookie());
  return res;
}
