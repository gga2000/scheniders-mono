import { z } from "zod";
import { ORDERS_BANDS } from "@/lib/merchant-guide/value";

/** One person's guide row (merchant_guide_progress), as the guide reads it. */

const answersSchema = z.object({
    channel: z.enum(["online", "online_and_shop"]).optional(),
    staff: z.boolean().optional(),
    /** «كم طلب يجيك باليوم؟», asked before the welcome; `catch` keeps an unknown answer from breaking the guide. */
    orders: z.enum(ORDERS_BANDS).optional().catch(undefined),
});
export type GuideAnswers = z.infer<typeof answersSchema>;

const firstOrderSchema = z.object({
    started_at: z.string().optional(),
    later_at: z.string().optional(),
    done_at: z.string().optional(),
    seen: z.array(z.enum(["statuses", "whatsapp"])).optional(),
});

const tourRecordSchema = z.object({
    started_at: z.string().optional(),
    later_at: z.string().optional(),
    done_at: z.string().optional(),
    seen: z.array(z.string()).optional(),
});

const phasesSchema = z.object({
    first_order: firstOrderSchema.optional(),
    courier: tourRecordSchema.optional(),
    products: tourRecordSchema.optional(),
    money: tourRecordSchema.optional(),
    customers: tourRecordSchema.optional(),
    team: tourRecordSchema.optional(),
    till: tourRecordSchema.optional(),
    look: tourRecordSchema.optional(),
    /** Linking Prime, the last phase (Ali, 19 Dec). */
    prime: tourRecordSchema.optional(),
    /** The staff tour, for a staff member's own row. */
    staff: tourRecordSchema.optional(),
    /** The practice after the first product: from Orders to adding the second one, alone. */
    find_product: tourRecordSchema.optional(),
    /** The merchant had no logo yet and put it off: it comes back before the shop opens. */
    logo_later_at: z.string().optional(),
    /** The look card right after the logo is behind them: a look picked there, or the one the shop had kept (foundation.ts). */
    look_picked_at: z.string().optional(),
    /** The first ready product, during the basics: the product step stays done from then on (foundation.ts). */
    product_ready_at: z.string().optional(),
    /** «دليلك» hidden for good from its list; Settings brings it back. */
    list_hidden_at: z.string().optional(),
    /** No laptop or iPad: the owner chose to set up on the phone (components/computer-setup). */
    phone_setup_at: z.string().optional(),
    /** Setup finished on a computer and the owner opened the app on the phone. */
    phone_open_at: z.string().optional(),
});
export type GuidePhases = z.infer<typeof phasesSchema>;
export type GuideTourRecord = z.infer<typeof tourRecordSchema>;

export const guideProgressSchema = z.object({
    answers: answersSchema,
    sound_on: z.boolean(),
    foundation_done_at: z.string().nullable(),
    done_seen_at: z.string().nullable(),
    phases: phasesSchema,
});

export const GUIDE_PROGRESS_COLUMNS = "answers, sound_on, foundation_done_at, done_seen_at, phases";
export type GuideProgress = z.infer<typeof guideProgressSchema>;
