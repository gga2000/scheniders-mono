import { z } from "zod";
import { dayNumber, dayOf } from "@/lib/baghdad-day";
import { trialDay } from "@/lib/trial-day";
import { fillStaffText, helloLine, staffTextBody, type StaffTextKey, type StaffTextOverrides } from "@/lib/staff-texts";

/**
 * The Trials track (admin app package 2, ideas 1 and 24): every shop on its
 * 7 free days, the day each setup step was done, the one step it is stuck
 * at, and what its store still lacks. The facts are counted in the database
 * for every trial shop at once (admin_trial_tracks,
 * 20261216020000_admin_trial_tools.sql); the rules that read them live here
 * so the page, the preview and the tests share them.
 */

/** The setup steps in the order a shop does them. "Stuck" is the first one not done. */
export const TRIAL_STEPS = [
  "first_product",
  "store_look",
  "delivery_prices",
  "first_order",
  "courier_link",
  "first_money",
] as const;
export type TrialStepKey = (typeof TRIAL_STEPS)[number];

/** A step's name, English and Iraqi Arabic. */
export const STEP_LABEL: Record<TrialStepKey, { en: string; ar: string }> = {
  first_product: { en: "First product", ar: "أول منتج" },
  store_look: { en: "Store look", ar: "شكل المتجر" },
  delivery_prices: { en: "Delivery prices", ar: "أسعار التوصيل" },
  first_order: { en: "First order", ar: "أول طلب" },
  courier_link: { en: "Courier link", ar: "ربط شركة التوصيل" },
  first_money: { en: "First money added", ar: "أول شحن للمحفظة" },
};

/** The days a trial track draws. A shop past them sits on the last circle. */
export const TRACK_DAYS = 7;

const stepSchema = z.object({
  key: z.enum(TRIAL_STEPS),
  done: z.boolean(),
  /** Null when the step is done but its day was never recorded (a logo, a fee typed at sign-up). */
  at: z.string().nullable(),
});

export const trialTrackSchema = z.object({
  tenant_id: z.string(),
  display_id: z.number().int(),
  name: z.string().nullable(),
  slug: z.string().nullable(),
  created_at: z.string(),
  trial_ends_at: z.string().nullable(),
  owner_phone: z.string().nullable(),
  /** Who of the team is on a set-up call with this shop right now, by name. */
  setup_call_by: z.string().nullable(),
  /** What a month costs once the trial ends (the shop's plan). */
  plan_price_iqd: z.number().nullable(),
  steps: z.array(stepSchema),
  check: z.object({
    logo: z.boolean(),
    products: z.number().int(),
    products_without_photo: z.number().int(),
    delivery_prices: z.boolean(),
    store_visitors: z.number().int(),
    /** An order made on the store itself, the set-up desk's test order or a real one. */
    store_order: z.boolean(),
    /** Staff sent the owner their store link from the set-up desk. */
    link_sent: z.boolean(),
  }),
  orders: z.number().int(),
  delivered: z.number().int(),
  lock_reason: z.string().nullable(),
  exit_reason: z
    .object({ reason: z.string(), note: z.string().nullable(), at: z.string() })
    .nullable(),
});
export type TrialTrack = z.infer<typeof trialTrackSchema>;
export const trialTracksSchema = z.array(trialTrackSchema);

/** The first step not done, or null when every step is done. */
export function stuckStep(track: Pick<TrialTrack, "steps">): TrialStepKey | null {
  for (const key of TRIAL_STEPS) {
    const step = track.steps.find((s) => s.key === key);
    if (!step?.done) return key;
  }
  return null;
}

/** The track day a step was done on (1..TRACK_DAYS), or null when its day is unknown. */
export function stepDay(createdAt: string, at: string | null): number | null {
  if (!at) return null;
  return Math.min(trialDay(createdAt, Date.parse(at)), TRACK_DAYS);
}

/** One circle of the track. */
export interface TrackCircle {
  day: number;
  /** Steps done that day, in step order. */
  done: TrialStepKey[];
  /** Today's circle. */
  today: boolean;
  /** Today's circle with the stuck step on it. */
  stuck: TrialStepKey | null;
  /** A day already lived. */
  past: boolean;
}

/** The 7 circles of a track, with each dated step on its day. */
export function trackCircles(track: TrialTrack, now: Date): TrackCircle[] {
  const today = Math.min(trialDay(track.created_at, now), TRACK_DAYS);
  const stuck = stuckStep(track);
  return Array.from({ length: TRACK_DAYS }, (_, i) => {
    const day = i + 1;
    const done = TRIAL_STEPS.filter((key) => {
      const step = track.steps.find((s) => s.key === key);
      return step?.done && stepDay(track.created_at, step.at) === day;
    });
    return { day, done, today: day === today, stuck: day === today ? stuck : null, past: day < today };
  });
}

/** Steps done on a day the database never recorded: shown beside the track, not on it. */
export function undatedSteps(track: TrialTrack): TrialStepKey[] {
  return TRIAL_STEPS.filter((key) => {
    const step = track.steps.find((s) => s.key === key);
    return step?.done && !step.at;
  });
}

/** Where a trial stands, for the card's colour strip and its chip. */
export type TrackState = "on_track" | "stuck" | "ends_today" | "ended" | "locked";

export function trackState(track: TrialTrack, now: Date): TrackState {
  if (track.lock_reason) return "locked";
  if (track.trial_ends_at && Date.parse(track.trial_ends_at) <= now.getTime()) return "ended";
  if (track.trial_ends_at && dayOf(track.trial_ends_at) === dayOf(now)) return "ends_today";
  // A shop that got its first order on time is on track, whatever setup is left.
  const firstOrder = track.steps.find((s) => s.key === "first_order");
  if (firstOrder?.done) return "on_track";
  return "stuck";
}

/** The store check (idea 24): what a new store still lacks, worst first. Read only. */
export type StoreGap =
  | { key: "no_products" }
  | { key: "few_products"; count: number }
  | { key: "no_photo"; count: number }
  | { key: "no_logo" }
  | { key: "no_delivery_prices" }
  | { key: "no_visitors" };

export const FEW_PRODUCTS = 3;

export function storeGaps(check: TrialTrack["check"]): StoreGap[] {
  const gaps: StoreGap[] = [];
  if (check.products === 0) gaps.push({ key: "no_products" });
  else if (check.products < FEW_PRODUCTS) gaps.push({ key: "few_products", count: check.products });
  if (check.products_without_photo > 0) gaps.push({ key: "no_photo", count: check.products_without_photo });
  if (!check.logo) gaps.push({ key: "no_logo" });
  if (!check.delivery_prices) gaps.push({ key: "no_delivery_prices" });
  if (check.store_visitors === 0) gaps.push({ key: "no_visitors" });
  return gaps;
}

/** A gap in words. */
export function gapText(gap: StoreGap, lang: "en" | "ar"): string {
  const ar = lang === "ar";
  switch (gap.key) {
    case "no_products":
      return ar ? "ماكو منتجات" : "No products";
    case "few_products":
      return ar ? `${gap.count} منتج بس` : `Only ${gap.count} product${gap.count === 1 ? "" : "s"}`;
    case "no_photo":
      return ar
        ? `${gap.count === 1 ? "منتج واحد" : `${gap.count} منتجات`} بلا صورة`
        : `${gap.count} product${gap.count === 1 ? "" : "s"} with no photo`;
    case "no_logo":
      return ar ? "ماكو شعار" : "No logo";
    case "no_delivery_prices":
      return ar ? "ماكو أسعار توصيل" : "No delivery prices";
    case "no_visitors":
      return ar ? "محد فتح المتجر بعد" : "No customer opened the store yet";
  }
}

/** Order the list for a call round: locked and ended first, then ends today, stuck, on track; older shops first. */
const STATE_RANK: Record<TrackState, number> = { locked: 0, ended: 1, ends_today: 2, stuck: 3, on_track: 4 };

export function sortTracks(tracks: readonly TrialTrack[], now: Date): TrialTrack[] {
  return [...tracks].sort(
    (a, b) =>
      STATE_RANK[trackState(a, now)] - STATE_RANK[trackState(b, now)] ||
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      a.tenant_id.localeCompare(b.tenant_id),
  );
}

/** The staff text a shop's WhatsApp button sends: the tip for its stuck step, the subscribe ask on its last day, else hello. */
export function trialMessageKey(track: TrialTrack, now: Date): StaffTextKey {
  const state = trackState(track, now);
  if (state === "ends_today" || state === "ended" || state === "locked") return "trial.ask_to_subscribe";
  if (state === "on_track") return "trial.on_track";
  const stuck = stuckStep(track);
  return stuck ? `trial.tip.${stuck}` : "trial.on_track";
}

/** The trial days left, 0 on the last day and after. */
export function trialDaysLeft(track: Pick<TrialTrack, "trial_ends_at">, now: Date): number {
  if (!track.trial_ends_at) return 0;
  return Math.max(0, dayNumber(dayOf(now), Date.parse(track.trial_ends_at)) - 1);
}

/** The filled message for a shop, as staff send it from their own WhatsApp. */
export function trialMessage(track: TrialTrack, now: Date, overrides: StaffTextOverrides = {}): string {
  const values: Record<string, string> = {
    hello: helloLine(track.name),
    days_left: String(trialDaysLeft(track, now)),
  };
  if (track.slug) values.store_link = `${track.slug}.usefermi.com`;
  if (track.plan_price_iqd) values.plan_price = `${Math.round(track.plan_price_iqd).toLocaleString("en-US")} د.ع`;
  return fillStaffText(staffTextBody(trialMessageKey(track, now), overrides), values);
}
