import type { Metadata } from "next";
import { z } from "zod";
import { StaffPaySlips } from "@/components/team/staff-pay-slips";
import { monthAsked } from "@/lib/staff-pay";

export const metadata: Metadata = { title: "Pay slips · Fermi Admin" };

/** Printed paper, outside the console's frame: ?month=2026-12, with &person= for one person's slip. */
export default async function StaffPaySlipsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { month, person } = await searchParams;
  const one = z.string().uuid().safeParse(person);
  return <StaffPaySlips month={monthAsked(typeof month === "string" ? month : null)} personId={one.success ? one.data : null} />;
}
