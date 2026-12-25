import type { NextResponse } from "next/server";
import type { GovernorateCode } from "@scheniders/shared";

const A_YEAR = { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax", httpOnly: true } as const;

/** This browser ordered: its next pages know that it bought before, and where
 *  it receives (the audience rules in components/v2-page.tsx). */
export function rememberOrdered(res: NextResponse, governorate: GovernorateCode | undefined): void {
  res.cookies.set("sb_ordered", "1", A_YEAR);
  if (governorate) res.cookies.set("sb_gov", governorate, A_YEAR);
}
