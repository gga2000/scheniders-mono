/**
 * When the courier paid a statement, from its header ("2026-03-07 16:43:12",
 * Baghdad time; the time may be missing). Null when the header has no day that
 * can be read, or one still to come: the caller then uses the moment it writes.
 */
export function statementPaidAt(header: string | undefined, now: number = Date.now()): string | null {
    const parts = /^\s*(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?/.exec(header ?? "");
    if (!parts) return null;
    const at = Date.parse(`${parts[1]}T${parts[2] ?? "12:00"}+03:00`);
    return Number.isNaN(at) || at > now ? null : new Date(at).toISOString();
}
