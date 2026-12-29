import { z } from "zod";
import { fillStaffText, helloLine, staffTextBody, type StaffTextOverrides } from "@/lib/staff-texts";
import { trackState, type TrialTrack } from "@/lib/trial-tracks";

/*
 * The set-up call desk (admin app round 1, Ali 24 Dec 2026): staff set a new
 * shop up with the owner on the phone, five steps on one page. The facts are
 * read live from the shop (admin_setup_facts, 20261224173500), so a step
 * ticks itself the moment the owner does it on their side.
 */

export const setupFactsSchema = z.object({
  tenant_id: z.string().uuid(),
  name: z.string().nullable(),
  display_id: z.number().int().nullable(),
  slug: z.string().nullable(),
  owner_phone: z.string().nullable(),
  products: z.number().int().min(0),
  logo: z.boolean(),
  delivery_prices: z.boolean(),
  /** What a customer pays, from the cheapest governorate to the dearest; null without prices. */
  delivery_from_iqd: z.number().nullable(),
  delivery_to_iqd: z.number().nullable(),
  /** Set in the store editor and not published: customers see none yet. */
  delivery_in_draft: z.boolean(),
  store_order_at: z.string().nullable(),
  call: z
    .object({ id: z.string().uuid(), started_at: z.string(), link_sent_at: z.string().nullable(), admin_name: z.string() })
    .nullable(),
  last_finished_at: z.string().nullable(),
  link_sent_at: z.string().nullable(),
});
export type SetupFacts = z.infer<typeof setupFactsSchema>;

export const SETUP_STEPS = ["products", "logo", "delivery", "test_order", "store_link"] as const;
export type SetupStepKey = (typeof SETUP_STEPS)[number];

export function setupStepDone(facts: SetupFacts, step: SetupStepKey): boolean {
  switch (step) {
    case "products":
      return facts.products > 0;
    case "logo":
      return facts.logo;
    case "delivery":
      return facts.delivery_prices;
    case "test_order":
      return facts.store_order_at !== null;
    case "store_link":
      return facts.link_sent_at !== null;
  }
}

/** The first step still open: the one the call is on. */
export function currentSetupStep(facts: SetupFacts): SetupStepKey | null {
  return SETUP_STEPS.find((step) => !setupStepDone(facts, step)) ?? null;
}

/** The steps a trial shop still lacks, by the desk's own rules (admin_trial_tracks reads them for every shop at once). */
export function setupLeft({ check }: TrialTrack): SetupStepKey[] {
  const has: Record<SetupStepKey, boolean> = {
    products: check.products > 0,
    logo: check.logo,
    delivery: check.delivery_prices,
    test_order: check.store_order,
    store_link: check.link_sent,
  };
  return SETUP_STEPS.filter((step) => !has[step]);
}

export interface SetupQueueRow {
  track: TrialTrack;
  left: SetupStepKey[];
}

/** A shop can sell without our message with its link, so the link alone keeps no shop on the list. */
export function cannotSellYet(row: SetupQueueRow): boolean {
  return row.left.some((step) => step !== "store_link");
}

/**
 * Trial shops still to set up, newest first: the sooner the call, the likelier
 * the shop starts. `open` is the shop on the desk: its row stays when its last
 * thing is there, so it does not vanish while the owner is still on the phone.
 */
export function setupQueue(tracks: readonly TrialTrack[], now: Date, open: string | null = null): SetupQueueRow[] {
  return tracks
    .filter((track) => {
      const state = trackState(track, now);
      return state !== "ended" && state !== "locked";
    })
    .map((track) => ({ track, left: setupLeft(track) }))
    .filter((row) => cannotSellYet(row) || row.track.tenant_id === open)
    .sort((a, b) => Date.parse(b.track.created_at) - Date.parse(a.track.created_at) || a.track.tenant_id.localeCompare(b.track.tenant_id));
}

/** "4:07", or "1:02:09" past the hour. */
export function callClock(startedAt: string, now: Date): string {
  const total = Math.max(0, Math.floor((now.getTime() - Date.parse(startedAt)) / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours > 0 ? `${hours}:${two(minutes)}:${two(total % 60)}` : `${minutes}:${two(total % 60)}`;
}

/** The store's address, as the owner shares it. */
export function storeAddress(slug: string): string {
  return `${slug}.usefermi.com`;
}

/** The WhatsApp message that hands the owner their store link. */
export function storeLinkMessage(facts: Pick<SetupFacts, "name" | "slug">, overrides: StaffTextOverrides = {}): string {
  const values: Record<string, string> = { hello: helloLine(facts.name) };
  if (facts.slug) values.store_link = storeAddress(facts.slug);
  return fillStaffText(staffTextBody("setup.store_link", overrides), values);
}

export const SETUP_PRICE_MAX = 50_000;
/** The smallest note there is: under it, "5" was typed for 5,000. */
const SETUP_PRICE_MIN = 250;
/** The usual price, only as a grey hint: what a customer pays is the owner's to say. */
export const SETUP_PRICE_HINT = 5_000;

/** What a customer can pay for delivery: nothing, or a real amount. */
export function isSetupPrice(amount: number): boolean {
  return Number.isInteger(amount) && (amount === 0 || (amount >= SETUP_PRICE_MIN && amount <= SETUP_PRICE_MAX));
}

const price = z.number().refine(isSetupPrice);
export const setupPricesSchema = z.object({ baghdad: price, others: price });
export const setupStepSchema = z.object({ step: z.enum(["start", "link_sent", "finish"]) });

const REFUSALS: Record<string, { status: number; error: string }> = {
  setup_shop_not_found: { status: 404, error: "That shop was not found." },
  setup_call_not_open: { status: 409, error: "This call was already finished. Start it again." },
  setup_price_out_of_range: { status: 400, error: "Delivery prices go from 0 to 50,000 IQD." },
  setup_store_not_ready: { status: 409, error: "This shop's store is not made yet. The owner opens Store once, then try again." },
  setup_prices_already_set: { status: 409, error: "This shop already has delivery prices. The owner changes them in the store editor." },
};

/** What the database's refusal means for the person, or null for a real failure. */
export function setupRefusal(error: { code?: string; message?: string } | null): { status: number; error: string } | null {
  if (!error?.message) return null;
  if (error.code === "42501") return { status: 403, error: "You are not allowed to do this." };
  return REFUSALS[error.message] ?? null;
}
