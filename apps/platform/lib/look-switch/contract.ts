// What the looks page and the server say to each other (/api/store-looks).
// Types and the body's shape only: the page's browser code reads this file.

import { z } from "zod";
import type { I18nString, PageId } from "@scheniders/shared";
import type { BusinessTypeId } from "@/lib/business-types";
import type { LookStatus } from "./change";
import type { OrderingWay } from "./ordering";

/** GET /api/store-looks: the shop as the page opens. */
export interface ShopLooksReply {
    status: LookStatus;
    /** What the shop sells, its main trade first. */
    trades: BusinessTypeId[];
    /** The look every plan opens: the one the first setup recommends. */
    free_look: string;
    ordering: OrderingWay;
    /** The path of a product to open, null while the shop shows none. */
    product_path: string | null;
    /** The shop's own colours: what `keep_colors` keeps. */
    colors: string[];
}

/** A look, and how to put it on. */
export const lookChoiceSchema = z.object({
    look: z.string().min(1).max(60),
    keep_colors: z.boolean().optional(),
    keep_product_page: z.boolean().optional(),
    /** Parts at the end of a page, shown or hidden by the merchant, by id. */
    parts: z.record(z.string().max(80), z.boolean()).optional(),
});
export type LookChoice = z.infer<typeof lookChoiceSchema>;

/** `how`: "live" for customers to see it, "draft" to edit it first. */
export const lookChangeSchema = lookChoiceSchema.extend({ how: z.enum(["live", "draft"]) });
export type LookChangeRequest = z.infer<typeof lookChangeSchema>;

/** A part of today's shop that stands at the end of its page. */
export interface LeftoverReply {
    id: string;
    page_id: PageId;
    name_i18n: I18nString;
    words: I18nString | null;
    photo: string | null;
    on: boolean;
}

/** POST /api/store-looks/try: the shop in the look, for its merchant alone. */
export interface TriedLookReply {
    /** Opens the shop's "try-" address for this browser, on its front page. */
    url: string;
    /** What of the merchant's moved in. */
    own: { words: number; photos: number };
    leftovers: LeftoverReply[];
    /** Our own pictures still standing in it, for the merchant to swap. */
    our_photos: number;
    ordering: OrderingWay;
}

/** POST /api/store-looks/change and /back. */
export interface LookChangeReply {
    status: LookStatus;
    /** Opens the shop as its customers now see it. Null when they see what
     *  they saw before: the change waits in the draft. */
    store_url: string | null;
}

export type StoreLooksError = "no_shop" | "no_look" | "nothing_to_change" | "draft_changed" | "bad_request";
