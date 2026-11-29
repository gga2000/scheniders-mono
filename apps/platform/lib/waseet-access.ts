import { z } from "zod";

/**
 * What the caller may do with the platform Al-Waseet account, as
 * GET /api/waseet/access answers it (lib/waseet-caller.ts decides it). Only
 * answers about the caller's own store: no store ids, no list, no secrets.
 */
export const waseetAccessSchema = z.object({
    /** The store is switched on for the platform Al-Waseet account. */
    enabled: z.boolean(),
    /** Look-ups: test the connection, load cities, regions and sizes. */
    canRead: z.boolean(),
    /** Change the city map and the store's Waseet settings. */
    canManage: z.boolean(),
    /** The account's invoices and money. */
    canSeeMoney: z.boolean(),
});
export type WaseetAccess = z.infer<typeof waseetAccessSchema>;
