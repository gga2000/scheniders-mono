import { z } from "zod";

/*
 * What the browser (lib/together.ts) and POST /api/together say to each other:
 * several reads in one request, one JSON line back per read, each sent as soon
 * as its answer is known.
 */

export const TOGETHER_PATH = "/api/together";

/** More reads than this in one moment go as a second request. */
export const MAX_READS = 24;

/**
 * Database functions that may travel together. Only ones that change nothing
 * (STABLE in the migrations): a read may be sent again after a dropped line,
 * a write may not.
 */
const READ_FUNCTIONS: ReadonlySet<string> = new Set([
    "get_customer_dashboard_stats",
    "get_orders_aggregates",
    "get_paginated_customers",
    "my_plan_switches",
    "product_costs",
    "shield_customer_trust",
]);

/** Our own status routes that may travel together, by path. */
export const OWN_READS = [
    "/api/prime/connection",
    "/api/reads",
    "/api/settings/auto-send/status",
    "/api/settings/meta-ads",
    "/api/support",
] as const;
export type OwnRead = (typeof OWN_READS)[number];

export const isOwnRead = (pathname: string): pathname is OwnRead => OWN_READS.some((path) => path === pathname);

/** Whether a request only reads, from a place this carrier serves. `path` is path and query, no host. */
export function mayTravel(method: string, path: string): boolean {
    const pathname = path.split("?", 1)[0];
    if (isOwnRead(pathname)) return method === "GET";
    const fn = /^\/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(pathname);
    if (fn) return method === "POST" && READ_FUNCTIONS.has(fn[1]);
    return (method === "GET" || method === "HEAD") && /^\/rest\/v1\/[a-z0-9_]+$/.test(pathname);
}

/** The request headers a database read needs. The rest are the carrier's own. */
export const CARRIED_REQUEST_HEADERS = ["accept", "accept-profile", "content-profile", "content-type", "prefer", "range", "range-unit"] as const;

const readSchema = z.object({
    method: z.enum(["GET", "HEAD", "POST"]),
    path: z.string().max(16_000),
    headers: z.partialRecord(z.enum(CARRIED_REQUEST_HEADERS), z.string().max(500)),
    body: z.string().max(100_000).optional(),
}).refine((read) => mayTravel(read.method, read.path), "Not a read that may travel together");
export type TogetherRead = z.infer<typeof readSchema>;

export const togetherRequestSchema = z.object({ reads: z.array(readSchema).min(1).max(MAX_READS) });

export const togetherLineSchema = z.object({
    /** Which read of the request this answers. */
    i: z.number().int().nonnegative(),
    status: z.number().int().min(200).max(599),
    headers: z.record(z.string(), z.string()),
    body: z.string(),
});
export type TogetherLine = z.infer<typeof togetherLineSchema>;
