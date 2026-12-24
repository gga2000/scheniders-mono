import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** The throwaway backend from stack/up.sh. Never taken from the environment, so a run can never reach the live one. */
export const BACKEND_URL = "http://localhost:54321";
export const PLATFORM_URL = "http://localhost:3000";
export const ADMIN_URL = "http://localhost:3002";
export const storeUrl = (slug: string, page = "/") => `http://${slug}.localhost:3001${page}`;

function stackValue(name: string): string {
    const file = fs.readFileSync(path.resolve(__dirname, "../stack/services.env"), "utf8");
    const value = file.match(new RegExp(`^${name}=(.+)$`, "m"))?.[1];
    if (!value) throw new Error(`${name} is missing from stack/services.env`);
    return value;
}

export const ANON_KEY = stackValue("ANON_KEY");
const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Reads and prepares data past every access rule. For checking results and setting the scene, never for the step under test. */
export const db: SupabaseClient = createClient(BACKEND_URL, stackValue("SERVICE_ROLE_KEY"), options);

/** What one signed-in person can do through the API, with the browser out of the way. */
export function clientFor(accessToken: string): SupabaseClient {
    return createClient(BACKEND_URL, ANON_KEY, { ...options, global: { headers: { Authorization: `Bearer ${accessToken}` } } });
}

export const anonymous = (): SupabaseClient => createClient(BACKEND_URL, ANON_KEY, options);

/** The rows of a query, or a thrown error: a check must never pass because its read failed. */
export async function rows<R extends { data: unknown; error: { message: string } | null }>(query: PromiseLike<R>): Promise<NonNullable<R["data"]>> {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (data === null || data === undefined) throw new Error("no data");
    return data;
}
