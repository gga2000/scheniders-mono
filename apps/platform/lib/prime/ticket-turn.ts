/** Whose turn an open ticket is, and since when (null when Prime gave the message no time). */
export interface PrimeTicketTurn {
    waitsOn: "shop" | "prime";
    since: string | null;
}

/** Prime left alone for this long gets a reminder button. */
export const PRIME_NUDGE_AFTER_MS = 2 * 86_400_000;

/** Prime wrote last: the shop's turn. The shop wrote last (or nobody yet): Prime's. A closed ticket is nobody's. */
export function primeTicketTurn(chat: { open: boolean; messages: readonly { at: string | null; fromPrime: boolean }[] }): PrimeTicketTurn | null {
    if (!chat.open) return null;
    const last = chat.messages.at(-1);
    return { waitsOn: last?.fromPrime ? "shop" : "prime", since: last?.at ?? null };
}

/** Whole days Prime has owed an answer once that is long enough to remind it; null before. */
export function primeNudgeDays(turn: PrimeTicketTurn | undefined, now: number): number | null {
    if (turn?.waitsOn !== "prime" || turn.since === null) return null;
    const waited = now - Date.parse(turn.since);
    return waited >= PRIME_NUDGE_AFTER_MS ? Math.floor(waited / 86_400_000) : null;
}
