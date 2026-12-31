import { z } from "zod";
import { BUSINESS_TYPE_LABELS } from "@scheniders/shared/business-type-labels";
import { signupBackLink } from "@scheniders/shared/signup-back-link";
import type { ConsoleLang } from "@/lib/console-lang";
import { fillStaffText, staffTextBody, type StaffTextOverrides } from "@/lib/staff-texts";

/**
 * People who gave their WhatsApp number on Fermi's sign-up page and left
 * before their shop was made (signup_starts, admin_signup_starts): one line a
 * number, the last 30 days.
 */
export const unfinishedSignupSchema = z.object({
  /** Their newest visit; the link in the message opens it. */
  id: z.string(),
  phone: z.string(),
  shop_name: z.string(),
  sells: z.array(z.string()),
  last_seen_at: z.string(),
  messaged_at: z.string().nullable(),
  messaged_by_email: z.string().nullable(),
  /** Their shop was made after staff messaged them. */
  came_back: z.boolean(),
  tenant_id: z.string().nullable(),
});
export type UnfinishedSignup = z.infer<typeof unfinishedSignupSchema>;
export const unfinishedSignupsSchema = z.array(unfinishedSignupSchema);

export const SIGNUP_MARKS = ["messaged", "dismissed", "restored"] as const;
export type SignupMark = (typeof SIGNUP_MARKS)[number];
export const signupMarkInputSchema = z.object({ id: z.uuid(), mark: z.enum(SIGNUP_MARKS) });

export type UnfinishedState = "waiting" | "messaged" | "came_back";

export function unfinishedState(person: UnfinishedSignup): UnfinishedState {
  if (person.came_back) return "came_back";
  return person.messaged_at === null ? "waiting" : "messaged";
}

/** How many of them are in each state, for the page's numbers. */
export function unfinishedCounts(people: readonly UnfinishedSignup[]): Record<UnfinishedState, number> {
  const counts: Record<UnfinishedState, number> = { waiting: 0, messaged: 0, came_back: 0 };
  for (const person of people) counts[unfinishedState(person)] += 1;
  return counts;
}

/** What they sell, in the page's language; an id this console does not know is left out. */
export function sellsWords(ids: readonly string[], lang: ConsoleLang): string {
  const labels: Readonly<Record<string, { ar: string; en: string }>> = BUSINESS_TYPE_LABELS;
  return ids.flatMap((id) => (Object.hasOwn(labels, id) ? [labels[id][lang]] : [])).join(lang === "ar" ? "، " : ", ");
}

/** The one message that brings them back, with the link that opens the sign-up where they stopped. */
export function unfinishedSignupMessage(person: UnfinishedSignup, overrides?: StaffTextOverrides): string {
  return fillStaffText(staffTextBody("signup.unfinished", overrides), {
    shop_name: person.shop_name,
    signup_link: signupBackLink(person.id),
  });
}
