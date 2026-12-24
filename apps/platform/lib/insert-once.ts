import { isConnectionFailure } from "@/lib/connection";
import { saveOnce } from "@/lib/save-once";
import { supabase } from "@/lib/supabase";

/**
 * Insert `row` with the id the client made for it. When the insert is refused
 * because an earlier try had landed, the landed row is returned. That is
 * looked up by the id and not read from the error, since a rule checked before
 * the id (the plan's product cap, a unique SKU) may be the one that speaks.
 */
export async function insertWithId<T>(table: string, id: string, row: Record<string, unknown>, columns = "*"): Promise<T> {
    const { data, error } = await supabase.from(table).insert({ ...row, id }).select(columns).single();
    if (!error) return data as T;
    if (isConnectionFailure(error)) throw error;
    const landed = await supabase.from(table).select(columns).eq("id", id).maybeSingle();
    if (landed.error) throw landed.error;
    if (landed.data) return landed.data as T;
    throw error;
}

/** Insert `row` once, however often the line drops or the button is pressed again (lib/save-once). */
export function insertOnce<T>(table: string, row: Record<string, unknown>, columns = "*"): Promise<T> {
    return saveOnce(table, row, (id) => insertWithId<T>(table, id, row, columns));
}
