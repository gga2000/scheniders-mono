import { z } from "zod";
import { CALL_OUTCOMES } from "@/lib/support";

/*
 * The shop window's steps (admin app package 3): log a call, take back money
 * added by mistake, send the owner a login link, change the owner's phone or
 * login email. What the browser sends, and the database refusals each step
 * can meet, in staff words (English for the API; the window words them in
 * Arabic by code).
 */

export const CallBodySchema = z
  .object({
    outcome: z.enum(CALL_OUTCOMES),
    note: z.string().trim().max(500, "Keep the note under 500 letters."),
    call_back_at: z.string().datetime({ offset: true }).nullable(),
    request_id: z.string().uuid("This page is out of date. Reload it and try again"),
  })
  .refine((body) => body.outcome !== "later" || body.call_back_at !== null, {
    message: "Pick when to call back.",
    path: ["call_back_at"],
  })
  .refine((body) => body.outcome === "later" || body.call_back_at === null, {
    message: "Only a call back has a time.",
    path: ["call_back_at"],
  });

export const CallEditSchema = z
  .object({
    outcome: z.enum(CALL_OUTCOMES),
    note: z.string().trim().max(500, "Keep the note under 500 letters."),
    call_back_at: z.string().datetime({ offset: true }).nullable(),
  })
  .refine((body) => body.outcome !== "later" || body.call_back_at !== null, {
    message: "Pick when to call back.",
    path: ["call_back_at"],
  });

export const CallSavedSchema = z.object({
  call_id: z.string().uuid(),
  outcome: z.enum(CALL_OUTCOMES),
  created_at: z.string().optional(),
  call_back_at: z.string().nullable().optional(),
  repeat: z.boolean().optional(),
});

export const TakeBackBodySchema = z.object({
  tx_id: z.string().uuid(),
  reason: z.string().trim().min(3, "Say why in a few words.").max(300, "Keep the reason under 300 letters."),
});

export const OwnerContactBodySchema = z.object({
  field: z.enum(["phone", "email"]),
  value: z.string().trim().min(1, "Type the new value.").max(254),
  reason: z.string().trim().max(300, "Keep the reason under 300 letters."),
  /** Only checks the new value and lists the shops that already use it; saves nothing. */
  dry_run: z.boolean(),
  /** The phone is on other shops and the staff member saw them. */
  shared_ok: z.boolean(),
});

export const SharedShopSchema = z.object({ id: z.string().uuid(), code: z.union([z.string(), z.number()]).transform(String), name: z.string() });
export type SharedShop = z.infer<typeof SharedShopSchema>;

export const OwnerContactAnswerSchema = z.object({
  success: z.boolean(),
  dry_run: z.boolean().optional(),
  error: z.string().optional(),
  from: z.string().nullable().optional(),
  to: z.string().nullable().optional(),
  shared_with: z.array(SharedShopSchema).optional(),
});

/** Every refusal the window's database functions raise, as a status and staff words. */
export const STEP_REFUSALS: Readonly<Record<string, { status: number; error: string }>> = {
  support_bad_outcome: { status: 400, error: "Pick answered, no answer or call later." },
  support_empty_name: { status: 400, error: "Your admin app name is empty. Set a name first." },
  support_shop_not_found: { status: 404, error: "This shop no longer exists." },
  call_back_needs_time: { status: 400, error: "Pick when to call back." },
  call_back_only_later: { status: 400, error: "Only a call back has a time." },
  call_back_time_out_of_range: { status: 400, error: "Pick a time from now to 60 days ahead." },
  call_not_found: { status: 404, error: "This call is no longer there." },
  call_not_yours: { status: 403, error: "Only the person who logged a call can change it." },
  call_edit_too_late: { status: 409, error: "A call can be changed for 10 minutes. Log a new one instead." },
  call_not_latest: { status: 409, error: "Someone logged a newer call. Log a new one instead." },
  take_back_needs_reason: { status: 400, error: "Say why in a few words." },
  take_back_not_by_hand: { status: 409, error: "Only money added by hand can be taken back." },
  take_back_done_twice: { status: 409, error: "This money was already taken back." },
  take_back_too_late: { status: 409, error: "Money can be taken back for 30 minutes only." },
  take_back_spent: { status: 409, error: "The shop already used this money, so it stays." },
  owner_contact_bad_field: { status: 400, error: "Pick the phone or the email." },
  owner_contact_no_shop: { status: 404, error: "This shop no longer exists." },
  owner_contact_needs_reason: { status: 400, error: "Say why in a few words." },
  owner_contact_bad_phone: { status: 400, error: "Type an Iraqi mobile number: 07 and 9 more digits." },
  owner_contact_same: { status: 409, error: "That is already the number on this shop." },
  owner_contact_bad_email: { status: 400, error: "Type a whole email address." },
  owner_contact_not_owner: { status: 409, error: "The shop's owner changed. Close the window and open it again." },
  owner_contact_login_not_moved: { status: 500, error: "The login email did not change. Nothing was saved." },
};

/** A database refusal (raise exception '<code>') in staff words; null for any other error. */
export function stepRefusal(error: { code?: string; message?: string } | null): { status: number; error: string } | null {
  if (!error?.message) return null;
  if (error.code === "42501") return { status: 403, error: "You are not allowed to do this." };
  return STEP_REFUSALS[error.message] ?? null;
}
