import type { NextResponse } from "next/server";
import type { GovernorateCode } from "@scheniders/shared";

const ORDERED_COOKIE = "sb_ordered";
const GOVERNORATE_COOKIE = "sb_gov";
const A_YEAR = { maxAge: 60 * 60 * 24 * 365, path: "/", sameSite: "lax", httpOnly: true } as const;

/** This browser ordered: its next pages know that it bought before, and where
 *  it receives (the audience rules in components/v2-page.tsx). */
export function rememberOrdered(res: NextResponse, governorate: GovernorateCode | undefined): void {
  res.cookies.set(ORDERED_COOKIE, "1", A_YEAR);
  if (governorate) res.cookies.set(GOVERNORATE_COOKIE, governorate, A_YEAR);
}

export function forgetOrdered(res: NextResponse): void {
  res.cookies.delete(ORDERED_COOKIE);
  res.cookies.delete(GOVERNORATE_COOKIE);
}
