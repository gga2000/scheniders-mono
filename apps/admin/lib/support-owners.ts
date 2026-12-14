import type { ConsoleLang } from "./console-lang";
import { z } from "zod";
import { BULK_MAX_SHOPS } from "@/lib/bulk-not-done";

/*
 * "Assign owner" in the merchants bulk bar: one support person for many shops
 * at once, in the same table the support desk uses (support_shop_owners, one
 * row a shop). Shared by the route and the picker.
 */

/** The roles a shop can be given to: the ones that answer support (as /api/support/team). */
export const OWNER_ROLES = ["support_staff", "super_admin"] as const;

/** POST /api/support/owner/bulk: the ticked shops, and who owns them now (never nobody: support_onboard_shops gives an unowned shop an owner within minutes). */
export const BulkOwnerSchema = z.object({
  tenantIds: z.array(z.string().uuid()).min(1).max(BULK_MAX_SHOPS),
  adminId: z.string().uuid(),
});

export type BulkOwnerInput = z.infer<typeof BulkOwnerSchema>;

/** One person the picker offers, with how many shops they own now. */
export const ownerChoiceSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  shops: z.number().int().nonnegative(),
});

export type OwnerChoice = z.infer<typeof ownerChoiceSchema>;

export const ownerChoicesAnswerSchema = z.object({ staff: z.array(ownerChoiceSchema) });

/** Most shops first, as the support desk reads its load; then by name. */
export function sortOwnerChoices(choices: OwnerChoice[]): OwnerChoice[] {
  return [...choices].sort((a, b) => b.shops - a.shops || a.name.localeCompare(b.name));
}

/** The name a staff row shows: its display name, else its email. */
export function ownerName(row: { display_name: string | null; email: string | null }): string {
  return row.display_name?.trim() || row.email || "Support";
}

const shopsWord = (n: number) => (n === 1 ? "1 shop" : `${n} shops`);

/** "متجر واحد"، "متجرين"، "3 متاجر"، "11 متجر"، "0 متجر". */
export function shopsWordAr(n: number): string {
  if (n === 1) return "متجر واحد";
  if (n === 2) return "متجرين";
  if (n >= 3 && n <= 10) return `${n} متاجر`;
  return `${n} متجر`;
}

/** The toast after the step went through. */
export function ownerDoneWords(count: number, lang: ConsoleLang = "en"): string {
  return lang === "ar" ? `انعيّن المسؤول لـ ${shopsWordAr(count)}` : `Owner set for ${shopsWord(count)}`;
}

/** The count beside a name in the picker. */
export function ownedWords(n: number, lang: ConsoleLang = "en"): string {
  return lang === "ar" ? shopsWordAr(n) : shopsWord(n);
}
